import { accessibleBy } from '@casl/prisma';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { UpdateRequest } from '../../generated/prisma/client.js';
import { Prisma, UpdateRequestState } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { eligibilitySelect, findAiRepairBlocker, findUpdateBlocker } from './update-eligibility.service.js';
import { activeUpdateRequestStates } from './update-request-state.js';
import { UpdateRequestTransitionService } from './update-request-transition.service.js';

/** Records the decisions of users about package updates. */
@Injectable()
export class UpdateRequestsService {
  /**
   * Initialize UpdateRequestsService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param transitions - Service applying state changes and creating runner jobs.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly transitions: UpdateRequestTransitionService,
  ) {}

  /**
   * Approve one major update, or a bundle of patch and minor updates of one repository.
   *
   * @param user - Authenticated user who approves the exact versions.
   * @param ability - Current ability of the user.
   * @param packageUpdateIds - Local identifiers of the approved updates.
   * @returns The identifier of the queued request.
   * @throws NotFoundException - An update is unavailable or not visible.
   * @throws BadRequestException - The updates cannot be approved together.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The repository blocks updates, or an update is already in progress.
   */
  async approve(user: AuthenticatedUser, ability: AppAbility, packageUpdateIds: string[]): Promise<string> {
    const updates = await this.prisma.packageUpdate.findMany({
      where: {
        AND: [
          accessibleBy(ability, CaslAction.Read).ofType(
            CaslSubject.PackageUpdate as never,
          ) as Prisma.PackageUpdateWhereInput,
          { id: { in: packageUpdateIds }, repository: { enabled: true }, state: 'AVAILABLE' },
        ],
      },
    });
    const [first] = updates;
    if (!first || updates.length !== packageUpdateIds.length)
      throw new NotFoundException('One or more package updates are not available.');
    if (updates.some(({ repositoryId }) => repositoryId !== first.repositoryId))
      throw new BadRequestException('A bundle must belong to one repository.');
    if (updates.length > 1 && updates.some(({ updateType }) => updateType === 'MAJOR'))
      throw new BadRequestException('Major updates must be approved individually.');
    const packages = new Set(
      updates.map((update) =>
        JSON.stringify([update.manager, update.manifest, update.packageName, update.currentVersion]),
      ),
    );
    if (packages.size !== updates.length)
      throw new BadRequestException('A bundle must contain only one version of each package.');
    await this.assertApprovable(ability, first.repositoryId);

    try {
      const request = await this.prisma.updateRequest.create({
        data: {
          decisions: { create: { kind: 'APPLY', userId: user.id, username: user.username } },
          items: {
            create: updates.map((update) => ({
              activePackageUpdateId: update.id,
              fromVersion: update.currentVersion,
              manager: update.manager,
              manifest: update.manifest,
              packageName: update.packageName,
              packageUpdateId: update.id,
              toVersion: update.newVersion,
              updateType: update.updateType,
            })),
          },
          jobs: { create: { kind: 'APPLY' } },
          repositoryId: first.repositoryId,
          updateType: updates.find(({ updateType }) => updateType !== 'PATCH')?.updateType ?? 'PATCH',
        },
      });
      return request.id;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('An update is already in progress for one or more packages.');
      throw error;
    }
  }

  /**
   * Cancel an active request. A pull request that already exists stays open.
   *
   * @param user - Authenticated user who cancels the request.
   * @param ability - Current ability of the user.
   * @param id - Local identifier of the update request.
   * @returns A promise that resolves when no further step can start.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The request is finished, or its merge is already running.
   */
  async cancel(user: AuthenticatedUser, ability: AppAbility, id: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const request = await this.lockManageable(transaction, ability, id);
      const runningMerge = await transaction.updateJob.count({
        where: { kind: 'MERGE', status: 'LEASED', updateRequestId: id },
      });
      if (runningMerge > 0) throw new ConflictException('The merge is already running.');
      const cancelled = await this.transitions.apply(
        transaction,
        request,
        { type: 'CANCELLED' },
        { cancelReason: 'USER' },
      );
      if (!cancelled) throw new ConflictException('The update request is already finished.');
      await transaction.updateDecision.create({
        data: {
          headSha: request.headSha,
          kind: 'CANCEL',
          updateRequestId: id,
          userId: user.id,
          username: user.username,
        },
      });
    });
  }

  /**
   * Confirm the merge of exactly the commit that the user has seen.
   *
   * @param user - Authenticated user who confirms the merge.
   * @param ability - Current ability of the user.
   * @param id - Local identifier of the update request.
   * @param headSha - Head commit the user confirmed.
   * @returns A promise that resolves when the merge is queued.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The request does not wait for a confirmation, or its commit changed.
   */
  async confirmMerge(user: AuthenticatedUser, ability: AppAbility, id: string, headSha: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const request = await this.lockManageable(transaction, ability, id);
      if (request.state !== UpdateRequestState.AWAITING_MERGE)
        throw new ConflictException('The update request does not wait for a merge confirmation.');
      if (request.headSha !== headSha) throw new ConflictException('The pull request changed after it was displayed.');
      await transaction.updateDecision.create({
        data: { headSha, kind: 'MERGE', updateRequestId: id, userId: user.id, username: user.username },
      });
      await this.transitions.apply(transaction, request, { type: 'MERGE_CONFIRMED' });
    });
  }

  /**
   * Allow one AI attempt to repair exactly the commit that the user has seen.
   *
   * @param user - Authenticated user who allows the attempt.
   * @param ability - Current ability of the user.
   * @param id - Local identifier of the update request.
   * @param headSha - Head commit the user has seen.
   * @returns A promise that resolves when the attempt is queued.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The request needs no help, permits no attempt, or its commit changed.
   */
  async allowAiRepair(user: AuthenticatedUser, ability: AppAbility, id: string, headSha: string): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const request = await this.lockManageable(transaction, ability, id);
      if (request.state !== UpdateRequestState.NEEDS_HELP)
        throw new ConflictException('The update request does not need help.');
      if (request.headSha !== headSha) throw new ConflictException('The pull request changed after it was displayed.');
      const repository = await transaction.repository.findUniqueOrThrow({ where: { id: request.repositoryId } });
      const blocker = findAiRepairBlocker({ ...request, repository });
      if (blocker) throw new ConflictException(`An AI repair is unavailable for this request: ${blocker}.`);
      await transaction.updateDecision.create({
        data: { headSha, kind: 'AI_REPAIR', updateRequestId: id, userId: user.id, username: user.username },
      });
      await this.transitions.apply(transaction, request, { type: 'AI_CONFIRMED' }, { aiAttempted: true });
    });
  }

  /**
   * Cancel active requests whose last deciding user no longer manages the repository.
   *
   * Steps that the runner already started may finish. The request is cancelled before the next step.
   *
   * @param repositoryIds - Repositories to check, or undefined for all.
   * @returns A promise that resolves when no step can start without a valid approval.
   */
  async cancelWithoutAccess(repositoryIds?: string[]): Promise<void> {
    const requests = await this.prisma.updateRequest.findMany({
      select: {
        decisions: {
          orderBy: { createdAt: 'desc' },
          select: { user: { select: { repositoryMemberships: true, role: true } } },
          take: 1,
          where: { kind: { not: 'CANCEL' } },
        },
        id: true,
        repositoryId: true,
      },
      where: { repositoryId: { in: repositoryIds }, state: { in: [...activeUpdateRequestStates] } },
    });
    for (const { decisions, id, repositoryId } of requests) {
      const user = decisions[0]?.user;
      const allowed =
        user?.role === 'SYSTEM_ADMIN' ||
        (user?.role === 'MANAGER' &&
          user.repositoryMemberships.some(
            (membership) => membership.repositoryId === repositoryId && membership.role === 'MANAGER',
          ));
      if (allowed) continue;
      await this.prisma.$transaction(async (transaction) => {
        const request = await this.transitions.lock(transaction, id);
        const running = await transaction.updateJob.count({ where: { status: 'LEASED', updateRequestId: id } });
        if (request && running === 0)
          await this.transitions.apply(transaction, request, { type: 'CANCELLED' }, { cancelReason: 'ACCESS_LOST' });
      });
    }
  }

  /**
   * Require management access and a repository that permits updates.
   *
   * @param ability - Current ability of the user.
   * @param repositoryId - Local identifier of the repository.
   * @returns A promise that resolves when updates can be approved.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The repository does not permit updates.
   */
  private async assertApprovable(ability: AppAbility, repositoryId: string): Promise<void> {
    const repository = ability.can(CaslAction.Update, CaslSubject.Repository)
      ? await this.prisma.repository.findFirst({
          select: eligibilitySelect,
          where: {
            AND: [
              accessibleBy(ability, CaslAction.Update).ofType(
                CaslSubject.Repository as never,
              ) as Prisma.RepositoryWhereInput,
              { id: repositoryId },
            ],
          },
        })
      : null;
    if (!repository) throw new ForbiddenException('Repository manager access is required.');
    const blocker = findUpdateBlocker(repository);
    if (blocker) throw new ConflictException(`Updates are unavailable for this repository: ${blocker}.`);
  }

  /**
   * Lock a request that the caller may manage.
   *
   * @param transaction - Transaction that holds the lock until it ends.
   * @param ability - Current ability of the user.
   * @param id - Local identifier of the update request.
   * @returns The locked request.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   */
  private async lockManageable(
    transaction: Prisma.TransactionClient,
    ability: AppAbility,
    id: string,
  ): Promise<UpdateRequest> {
    if (!(await this.isAccessible(transaction, ability, CaslAction.Read, id)))
      throw new NotFoundException('Update request not found.');
    if (!(await this.isAccessible(transaction, ability, CaslAction.Update, id)))
      throw new ForbiddenException('Repository manager access is required.');
    const request = await this.transitions.lock(transaction, id);
    if (!request) throw new NotFoundException('Update request not found.');
    return request;
  }

  /**
   * Check in the database whether the caller may perform an action on a request.
   *
   * @param transaction - Transaction in which the request is checked.
   * @param ability - Current ability of the user.
   * @param action - Required action.
   * @param id - Local identifier of the update request.
   * @returns Whether the request exists and permits the action.
   */
  private async isAccessible(
    transaction: Prisma.TransactionClient,
    ability: AppAbility,
    action: CaslAction,
    id: string,
  ): Promise<boolean> {
    if (!ability.can(action, CaslSubject.UpdateRequest)) return false;
    const restriction = accessibleBy(ability, action).ofType(CaslSubject.UpdateRequest as never);
    const count = await transaction.updateRequest.count({
      where: { AND: [{ id }, restriction as Prisma.UpdateRequestWhereInput] },
    });
    return count > 0;
  }
}
