import { accessibleBy } from '@casl/prisma';
import { Injectable } from '@nestjs/common';

import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma, Repository, UpdateRequest } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AiRepairBlocker, UpdateBlocker, UpdateRepositoryStatusDto } from './dto/update-request.dto.js';

/** Repository data that decides whether its updates can be approved. */
export const eligibilitySelect = {
  id: true,
  name: true,
  owner: true,
  providerAccount: { select: { providerType: true } },
  runnerAssignment: { select: { runner: { select: { lastSeenAt: true } } } },
  updatesEnabled: true,
  workflowRuns: { select: { id: true }, take: 1, where: { pullRequestId: { not: null } } },
} satisfies Prisma.RepositorySelect;

type EligibilityModel = Prisma.RepositoryGetPayload<{ select: typeof eligibilitySelect }>;

/**
 * Decide whether the user may allow an AI attempt for a request that needs help.
 *
 * @param request - Update request with the coding project of its repository.
 * @returns The first obstacle, or null when an attempt can be allowed.
 */
export function findAiRepairBlocker(
  request: Pick<UpdateRequest, 'aiAttempted' | 'headSha' | 'pullRequestNumber'> & {
    repository: Pick<Repository, 'codingProjectKey'>;
  },
): AiRepairBlocker | null {
  if (request.aiAttempted) return 'ALREADY_ATTEMPTED';
  if (!request.pullRequestNumber || !request.headSha) return 'NO_PULL_REQUEST';
  return request.repository.codingProjectKey ? null : 'NO_CODING_PROJECT';
}

/**
 * Find the first reason why updates of a repository cannot be approved.
 *
 * @param repository - Repository loaded with `eligibilitySelect`.
 * @returns The reason, or null when updates can be approved.
 */
export function findUpdateBlocker(repository: EligibilityModel): UpdateBlocker | null {
  // Only GitHub synchronization binds checks to the head commit of a pull request.
  if (repository.providerAccount.providerType !== 'GITHUB') return 'PROVIDER_NOT_SUPPORTED';
  if (!repository.updatesEnabled) return 'NOT_ENABLED';
  if (!repository.runnerAssignment) return 'NO_RUNNER';
  return repository.workflowRuns.length === 0 ? 'NO_CHECKS' : null;
}

/** Reports in which visible repositories package updates can be approved. */
@Injectable()
export class UpdateEligibilityService {
  /**
   * Initialize UpdateEligibilityService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Describe every enabled repository that the caller may read.
   *
   * @param ability - Caller ability that restricts the result.
   * @returns Blocking reason, management right, and last runner contact per repository.
   */
  async list(ability: AppAbility): Promise<UpdateRepositoryStatusDto[]> {
    const [repositories, manageable] = await Promise.all([
      this.prisma.repository.findMany({
        orderBy: [{ owner: 'asc' }, { name: 'asc' }, { id: 'asc' }],
        select: eligibilitySelect,
        where: { AND: [this.accessible(ability, CaslAction.Read), { enabled: true }] },
      }),
      ability.can(CaslAction.Update, CaslSubject.Repository)
        ? this.prisma.repository.findMany({
            select: { id: true },
            where: { AND: [this.accessible(ability, CaslAction.Update), { enabled: true }] },
          })
        : [],
    ]);
    const manageableIds = new Set(manageable.map(({ id }) => id));
    return repositories.map((repository) => ({
      blocker: findUpdateBlocker(repository),
      canManage: manageableIds.has(repository.id),
      repositoryId: repository.id,
      repositoryName: repository.name,
      repositoryOwner: repository.owner,
      runnerLastSeenAt: repository.runnerAssignment?.runner.lastSeenAt ?? null,
    }));
  }

  /**
   * Restrict repositories to those accessible through the supplied ability.
   *
   * @param ability - Caller ability used to derive the database restriction.
   * @param action - Required action.
   * @returns Prisma where input that enforces repository access.
   */
  private accessible(ability: AppAbility, action: CaslAction): Prisma.RepositoryWhereInput {
    return accessibleBy(ability, action).ofType(CaslSubject.Repository as never) as Prisma.RepositoryWhereInput;
  }
}
