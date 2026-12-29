import { Injectable } from '@nestjs/common';

import {
  type Issue,
  type Prisma,
  type PullRequest,
  type WorkItem,
  WorkItemKind,
  WorkItemState,
  WorkItemStateReason,
  WorkItemTaskErrorCode,
  WorkItemTaskKind,
  WorkItemTaskStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { fingerprintIssue, fingerprintPullRequest } from './work-item-fingerprint.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

/** Branch that the runner uses for the pull request of a package update. */
const updateBranchPattern = /^ezrepo\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;

/** Synchronized facts about the issue or pull request of an item. */
interface SubjectState {
  /** Null while the subject is open. */
  closedReason: 'CLOSED' | 'MERGED' | null;
  fingerprint: string;
  /** Whether items may be created without a notification. */
  baseline: boolean;
}

/** Advances work items from the data of the read-only provider synchronization. */
@Injectable()
export class WorkItemProgressService {
  /**
   * Initialize WorkItemProgressService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param transitions - Service applying status changes.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly transitions: WorkItemTransitionService,
  ) {}

  /**
   * Create or update the item of a synchronized issue.
   *
   * @param transaction - Transaction that persists the issue.
   * @param issue - Persisted issue.
   * @param baseline - Whether this is the first synchronization of the repository, which announces nothing.
   * @returns A promise that resolves when the item matches the issue.
   */
  async synchronizeIssue(transaction: Prisma.TransactionClient, issue: Issue, baseline: boolean): Promise<void> {
    await this.synchronize(
      transaction,
      { issueId: issue.id },
      { issueId: issue.id, kind: WorkItemKind.ISSUE, repositoryId: issue.repositoryId },
      { baseline, closedReason: issue.state === 'OPEN' ? null : 'CLOSED', fingerprint: fingerprintIssue(issue) },
    );
  }

  /**
   * Create or update the item of a synchronized pull request.
   *
   * @param transaction - Transaction that persists the pull request.
   * @param pullRequest - Persisted pull request.
   * @param baseline - Whether this is the first synchronization of the repository, which announces nothing.
   * @returns A promise that resolves when the item matches the pull request.
   */
  async synchronizePullRequest(
    transaction: Prisma.TransactionClient,
    pullRequest: PullRequest,
    baseline: boolean,
  ): Promise<void> {
    await this.synchronize(
      transaction,
      { pullRequestId: pullRequest.id },
      {
        kind: WorkItemKind.PULL_REQUEST,
        pullRequestId: pullRequest.id,
        repositoryId: pullRequest.repositoryId,
        updateRequestId: await this.findUpdateRequest(transaction, pullRequest),
      },
      {
        baseline,
        closedReason: pullRequest.state === 'OPEN' ? null : pullRequest.state,
        fingerprint: fingerprintPullRequest(pullRequest),
      },
    );
  }

  /**
   * Return items to the inbox whose last approving user no longer manages the repository.
   *
   * @param repositoryIds - Repositories to check, or undefined for all.
   * @returns A promise that resolves when no item has an approval without access.
   */
  async revokeWithoutAccess(repositoryIds?: string[]): Promise<void> {
    const items = await this.prisma.workItem.findMany({
      select: {
        decisions: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { user: { select: { repositoryMemberships: true, role: true } } },
          take: 1,
        },
        id: true,
        repositoryId: true,
      },
      where: {
        repositoryId: { in: repositoryIds },
        state: { in: [WorkItemState.APPROVED, WorkItemState.IN_PROGRESS] },
      },
    });
    for (const { decisions, id, repositoryId } of items) {
      const user = decisions[0]?.user;
      const allowed =
        user?.role === 'SYSTEM_ADMIN' ||
        (user?.role === 'MANAGER' &&
          user.repositoryMemberships.some(
            (membership) => membership.repositoryId === repositoryId && membership.role === 'MANAGER',
          ));
      if (allowed) continue;
      await this.prisma.$transaction(async (transaction) => {
        const item = await this.transitions.lock(transaction, id);
        if (item)
          await this.transitions.apply(
            transaction,
            item,
            { type: 'ACCESS_LOST' },
            { reason: WorkItemStateReason.ACCESS_LOST },
          );
      });
    }
  }

  /**
   * End agent tasks whose runner stopped reporting. They never run twice, because a prompt has effects and costs.
   *
   * @returns A promise that resolves when no agent task has an expired lease.
   */
  async failExpiredAgentTasks(): Promise<void> {
    const expired = {
      kind: { in: [WorkItemTaskKind.PLAN, WorkItemTaskKind.IMPLEMENT] },
      leaseExpiresAt: { lte: new Date() },
      status: WorkItemTaskStatus.LEASED,
    } satisfies Prisma.WorkItemTaskWhereInput;
    const tasks = await this.prisma.workItemTask.findMany({ select: { id: true, workItemId: true }, where: expired });
    for (const { id, workItemId } of tasks) {
      await this.prisma.$transaction(async (transaction) => {
        const item = await this.transitions.lock(transaction, workItemId);
        // The runner may have reported in the meantime.
        const failed = await transaction.workItemTask.updateMany({
          data: {
            errorCode: WorkItemTaskErrorCode.TIME_LIMIT,
            finishedAt: new Date(),
            leaseExpiresAt: null,
            status: WorkItemTaskStatus.FAILED,
          },
          where: { ...expired, id },
        });
        if (item && failed.count > 0) await this.transitions.apply(transaction, item, { type: 'TASK_FAILED' }, {});
      });
    }
  }

  /**
   * Create a missing item, or move an existing item to the status of its subject.
   *
   * @param transaction - Transaction that persists the subject.
   * @param where - Unique relation of the item.
   * @param data - Relations of the item.
   * @param subject - Synchronized facts about the issue or pull request.
   * @returns A promise that resolves when the item matches its subject.
   */
  private async synchronize(
    transaction: Prisma.TransactionClient,
    where: Prisma.WorkItemWhereUniqueInput,
    data: Prisma.WorkItemUncheckedCreateInput,
    subject: SubjectState,
  ): Promise<void> {
    const existing = await transaction.workItem.findUnique({ select: { id: true }, where });
    if (!existing) {
      if (subject.closedReason) return;
      await transaction.workItem.create({
        data: {
          ...data,
          announcedAt: subject.baseline ? new Date() : null,
          stateReason: WorkItemStateReason.FOUND,
          transitions: { create: { reason: WorkItemStateReason.FOUND, toState: WorkItemState.NEW } },
        },
      });
      return;
    }
    const item = await this.transitions.lock(transaction, existing.id);
    if (!item) return;
    if (data.updateRequestId !== undefined && data.updateRequestId !== item.updateRequestId)
      await transaction.workItem.update({
        data: { updateRequestId: data.updateRequestId },
        where: { id: item.id },
      });
    await this.follow(transaction, item, subject);
  }

  /**
   * Apply the one status change that the synchronized subject requires.
   *
   * @param transaction - Transaction that holds the lock of the item.
   * @param item - Locked work item.
   * @param subject - Synchronized facts about the issue or pull request.
   * @returns A promise that resolves when the status matches the subject.
   */
  private async follow(transaction: Prisma.TransactionClient, item: WorkItem, subject: SubjectState): Promise<void> {
    if (subject.closedReason) {
      await this.transitions.apply(transaction, item, { type: 'CLOSED' }, { reason: subject.closedReason });
      return;
    }
    // An issue can stay open after its linked pull request completed it. Only a closed subject can be reopened.
    const wasClosed = item.kind === WorkItemKind.PULL_REQUEST || item.stateReason === WorkItemStateReason.CLOSED;
    if (item.state === WorkItemState.DONE && wasClosed) {
      await this.transitions.apply(transaction, item, { type: 'REOPENED' }, { reason: WorkItemStateReason.REOPENED });
      return;
    }
    const changed = item.approvedFingerprint !== null && item.approvedFingerprint !== subject.fingerprint;
    if (changed && !item.linkedPullRequestId)
      await this.transitions.apply(
        transaction,
        item,
        { type: 'CONTENT_CHANGED' },
        { reason: WorkItemStateReason.CONTENT_CHANGED },
      );
  }

  /**
   * Find the package update that owns a pull request.
   *
   * @param transaction - Transaction that persists the pull request.
   * @param pullRequest - Persisted pull request.
   * @returns The local identifier of the update request, or null for every other pull request.
   */
  private async findUpdateRequest(
    transaction: Prisma.TransactionClient,
    pullRequest: PullRequest,
  ): Promise<string | null> {
    const id = updateBranchPattern.exec(pullRequest.sourceBranch)?.[1];
    if (!id) return null;
    const request = await transaction.updateRequest.findFirst({
      select: { id: true },
      where: {
        id,
        // The runner reports the number shortly after it created the pull request.
        OR: [{ pullRequestNumber: null }, { pullRequestNumber: pullRequest.number }],
        repositoryId: pullRequest.repositoryId,
      },
    });
    return request?.id ?? null;
  }
}
