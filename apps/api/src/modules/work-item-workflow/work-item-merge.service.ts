import { Injectable } from '@nestjs/common';

import {
  type Prisma,
  type PullRequest,
  type WorkItem,
  WorkItemDecisionKind,
  WorkItemState,
  WorkItemStateReason,
  WorkItemTaskKind,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderSyncQueueService, updateSyncIntervalMs } from '../providers/sync-queue.service.js';
import { checkSettleMs, findChecks, missingChecksMs } from '../workflow-runs/commit-checks.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

/** Payload of a MERGE task. */
export interface MergeTaskPayload extends Prisma.JsonObject {
  expectedHeadSha: string;
  expectedTargetBranch: string;
}

const mergeableItems = {
  repository: { enabled: true, mergesEnabledAt: { not: null } },
  state: WorkItemState.APPROVED,
  updateRequestId: null,
} satisfies Prisma.WorkItemWhereInput;

/** Asks the runner to merge approved pull requests after all checks of the approved commit passed. */
@Injectable()
export class WorkItemMergeService {
  /**
   * Initialize WorkItemMergeService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param queue - Durable queue used for targeted synchronizations.
   * @param transitions - Service applying status changes.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly queue: ProviderSyncQueueService,
    private readonly transitions: WorkItemTransitionService,
  ) {}

  /**
   * Check every approved pull request once, and queue missing synchronizations of those that still wait.
   *
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns A promise that resolves when every approved pull request is checked.
   */
  async advanceAll(now = new Date()): Promise<void> {
    const items = await this.prisma.workItem.findMany({
      orderBy: [{ stateChangedAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
      where: { ...mergeableItems, pullRequestId: { not: null } },
    });
    for (const { id } of items) {
      const waiting = await this.prisma.$transaction((transaction) => this.advance(transaction, id, now));
      if (!waiting) continue;
      const settledAt = waiting.since.getTime() + checkSettleMs;
      const requiredSince = Math.max(now.getTime() - updateSyncIntervalMs, settledAt <= now.getTime() ? settledAt : 0);
      await this.queue.enqueueOutdatedPullRequests(waiting.repositoryId, new Date(requiredSince), now);
    }
  }

  /**
   * Create the task of one approved pull request, or end its approval because of its checks.
   *
   * @param transaction - Transaction that locks the item.
   * @param id - Local identifier of the work item.
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns The repository and the start of the current step, or null when no change at the provider is expected.
   */
  private async advance(
    transaction: Prisma.TransactionClient,
    id: string,
    now: Date,
  ): Promise<{ repositoryId: string; since: Date } | null> {
    await this.transitions.lock(transaction, id);
    // Anything may have changed before the lock.
    const item = await transaction.workItem.findFirst({
      include: {
        decisions: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
        pullRequest: true,
        repository: { select: { lastSyncAt: true, mergesEnabledAt: true } },
      },
      where: { ...mergeableItems, id },
    });
    const decision = item?.decisions[0];
    const approving = decision?.kind === WorkItemDecisionKind.APPROVE || decision?.kind === WorkItemDecisionKind.RETRY;
    // An approval from before the activation was given without the intention to merge.
    if (!item?.pullRequest || !approving || decision.createdAt < item.repository.mergesEnabledAt!) return null;

    const waiting = { repositoryId: item.repositoryId, since: item.stateChangedAt };
    const task = await transaction.workItemTask.findUnique({
      where: { workItemId_kind_key: { key: decision.id, kind: WorkItemTaskKind.MERGE, workItemId: id } },
    });
    // Only the synchronization confirms a merge.
    if (task) return { ...waiting, since: task.finishedAt ?? waiting.since };

    // A synchronized change ends the approval. Until then, the checks could belong to another commit.
    if (!item.approvedHeadSha || !item.approvedTargetBranch || !this.isApproved(item, item.pullRequest)) return waiting;
    const synchronizedMs = (item.repository.lastSyncAt?.getTime() ?? 0) - item.stateChangedAt.getTime();
    if (synchronizedMs < checkSettleMs) return waiting;

    const { type } = await findChecks(transaction, item.pullRequest);
    const missing = type === 'MISSING' && synchronizedMs >= missingChecksMs;
    if (type === 'FAILED' || missing) {
      const reason = missing ? WorkItemStateReason.CHECKS_MISSING : WorkItemStateReason.CHECKS_FAILED;
      await this.transitions.apply(transaction, item, { type: 'TASK_FAILED' }, { reason });
      return null;
    }
    if (type !== 'PASSED' || item.pullRequest.draft) return waiting;
    const payload: MergeTaskPayload = {
      expectedHeadSha: item.approvedHeadSha,
      expectedTargetBranch: item.approvedTargetBranch,
    };
    await transaction.workItemTask.create({
      data: { decisionId: decision.id, key: decision.id, kind: WorkItemTaskKind.MERGE, payload, workItemId: id },
    });
    return { ...waiting, since: now };
  }

  /**
   * Check whether the synchronized pull request is still the approved one.
   *
   * @param item - Approved work item.
   * @param pullRequest - Synchronized pull request.
   * @returns Whether the commit and the target branch are unchanged.
   */
  private isApproved(item: WorkItem, pullRequest: PullRequest): boolean {
    return (
      pullRequest.state === 'OPEN' &&
      pullRequest.headSha === item.approvedHeadSha &&
      pullRequest.targetBranch === item.approvedTargetBranch
    );
  }
}
