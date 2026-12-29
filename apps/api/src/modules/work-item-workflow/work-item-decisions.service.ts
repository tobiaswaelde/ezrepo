import { accessibleBy } from '@casl/prisma';
import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';

import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma, WorkItemState } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { AvailableDecision } from './dto/work-item.dto.js';
import { findApprovalBlocker, startsWork } from './work-item-approval.js';
import { fingerprintWorkItem } from './work-item-fingerprint.js';
import { lastFailure, nextWorkItemState, toDecisionEvent } from './work-item-state.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

/** Records the decisions of users about issues and pull requests. */
@Injectable()
export class WorkItemDecisionsService {
  /**
   * Initialize WorkItemDecisionsService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param transitions - Service applying status changes.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly transitions: WorkItemTransitionService,
  ) {}

  /**
   * Decide about exactly the content that the user has seen.
   *
   * @param user - Authenticated user who decides.
   * @param ability - Current ability of the user.
   * @param id - Local identifier of the work item.
   * @param kind - Decision of the user.
   * @param fingerprint - Fingerprint of the displayed content.
   * @returns A promise that resolves when the decision is stored.
   * @throws NotFoundException - The item does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The content or status changed, or the item is not decided in the inbox.
   */
  async decide(
    user: AuthenticatedUser,
    ability: AppAbility,
    id: string,
    kind: AvailableDecision,
    fingerprint: string,
  ): Promise<void> {
    const [visible, manageable] = await Promise.all([
      this.findAccessible(ability, CaslAction.Read, [id]),
      this.findAccessible(ability, CaslAction.Update, [id]),
    ]);
    if (visible.length === 0) throw new NotFoundException('Work item not found.');
    if (manageable.length === 0) throw new ForbiddenException('Repository manager access is required.');
    const conflict = await this.prisma.$transaction((transaction) =>
      this.record(transaction, user, id, kind, fingerprint),
    );
    if (conflict) throw new ConflictException(conflict);
  }

  /**
   * Reject several items. Items that cannot be rejected anymore are skipped.
   *
   * @param user - Authenticated user who decides.
   * @param ability - Current ability of the user.
   * @param ids - Local identifiers of the work items.
   * @returns Local identifiers of the rejected items.
   */
  async reject(user: AuthenticatedUser, ability: AppAbility, ids: string[]): Promise<string[]> {
    const rejected: string[] = [];
    for (const id of await this.findAccessible(ability, CaslAction.Update, ids)) {
      const conflict = await this.prisma.$transaction((transaction) => this.record(transaction, user, id, 'REJECT'));
      if (!conflict) rejected.push(id);
    }
    return rejected;
  }

  /**
   * Store one decision together with its status change.
   *
   * @param transaction - Transaction that locks the item.
   * @param user - Authenticated user who decides.
   * @param id - Local identifier of the work item.
   * @param kind - Decision of the user.
   * @param fingerprint - Fingerprint of the displayed content, or undefined to accept the current content.
   * @returns The reason why nothing was stored, or null after the decision was stored.
   */
  private async record(
    transaction: Prisma.TransactionClient,
    user: AuthenticatedUser,
    id: string,
    kind: AvailableDecision,
    fingerprint?: string,
  ): Promise<string | null> {
    const item = await this.transitions.lock(transaction, id);
    if (!item) return 'The work item does not exist anymore.';
    const content = await transaction.workItem.findUniqueOrThrow({
      select: { issue: true, pullRequest: true, repository: { select: { enabled: true, mergesEnabledAt: true } } },
      where: { id },
    });
    if (!content.repository.enabled) return 'The repository is disabled.';
    if (item.updateRequestId) return 'This pull request is decided as a package update.';
    const current = fingerprintWorkItem(content);
    if (fingerprint !== undefined && fingerprint !== current) return 'The content changed after it was displayed.';
    const event = toDecisionEvent(kind, await this.findFailedState(transaction, id));
    if (!event || !nextWorkItemState(item.kind, item.state, event))
      return 'This decision is not possible in the current status.';
    if (startsWork(kind) && (await findApprovalBlocker(transaction, content)))
      return 'This pull request cannot be merged at the moment.';
    const decision = await transaction.workItemDecision.create({
      data: { fingerprint: current, kind, userId: user.id, username: user.username, workItemId: id },
    });
    await this.transitions.apply(transaction, item, event, {
      approved: {
        approvedFingerprint: current,
        approvedHeadSha: content.pullRequest?.headSha ?? null,
        approvedTargetBranch: content.pullRequest?.targetBranch ?? null,
      },
      decisionId: decision.id,
    });
    return null;
  }

  /**
   * Find the status before the last failure of an item.
   *
   * @param transaction - Transaction that holds the lock of the item.
   * @param id - Local identifier of the work item.
   * @returns The status to which a retry returns, or null when the item never failed.
   */
  private async findFailedState(transaction: Prisma.TransactionClient, id: string): Promise<WorkItemState | null> {
    const failure = await transaction.workItemTransition.findFirst({
      ...lastFailure,
      where: { ...lastFailure.where, workItemId: id },
    });
    return failure?.fromState ?? null;
  }

  /**
   * Find the items on which the caller may perform an action.
   *
   * @param ability - Current ability of the user.
   * @param action - Required action.
   * @param ids - Local identifiers of the requested items.
   * @returns Local identifiers of the permitted items.
   */
  private async findAccessible(ability: AppAbility, action: CaslAction, ids: string[]): Promise<string[]> {
    if (!ability.can(action, CaslSubject.WorkItem)) return [];
    const restriction = accessibleBy(ability, action).ofType(CaslSubject.WorkItem as never);
    const items = await this.prisma.workItem.findMany({
      orderBy: { id: 'asc' },
      select: { id: true },
      where: { AND: [{ id: { in: ids } }, restriction as Prisma.WorkItemWhereInput] },
    });
    return items.map(({ id }) => id);
  }
}
