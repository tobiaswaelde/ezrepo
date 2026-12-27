import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import {
  type Prisma,
  type PullRequest,
  type UpdateRequest,
  UpdateRequestState,
  type WorkflowRun,
  type WorkflowRunStatus,
} from '../../generated/prisma/client.js';
import { JobRunnerService } from '../../jobs/job-runner.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { ProviderSyncQueueService, updateSyncIntervalMs } from '../providers/sync-queue.service.js';
import { UpdateRequestAnnouncementService } from './update-request-announcement.service.js';
import { activeUpdateRequestStates } from './update-request-state.js';
import { UpdateRequestTransitionService } from './update-request-transition.service.js';
import { UpdateRequestsService } from './update-requests.service.js';

/** Time in which a provider creates the checks of a new commit. */
const checkSettleMs = 60_000;
/** Time after which a commit without checks needs help. */
const missingChecksMs = 60 * 60_000;

const failedStatuses: WorkflowRunStatus[] = ['FAILED', 'CANCELLED'];
const passedStatuses: WorkflowRunStatus[] = ['SUCCESS', 'SKIPPED'];
/** States that end through a change at the provider and therefore need recent data. */
const waitingStates: UpdateRequestState[] = [UpdateRequestState.CHECKING, UpdateRequestState.MERGING];

type CheckRun = Pick<WorkflowRun, 'awaitingApproval' | 'status' | 'url'>;

/** Combined result of all checks of one commit. */
export type CheckResult =
  { failureUrl: string; type: 'FAILED' } | { type: 'MISSING' } | { type: 'PASSED' } | { type: 'PENDING' };

/**
 * Combine the newest run of every workflow. Pending, unknown, and missing checks never count as passed.
 *
 * @param runs - Newest run of every workflow for the same commit.
 * @returns The combined result.
 */
export function evaluateChecks(runs: CheckRun[]): CheckResult {
  const failed = runs.find(({ status }) => failedStatuses.includes(status));
  if (failed) return { failureUrl: failed.url, type: 'FAILED' };
  if (runs.length === 0) return { type: 'MISSING' };
  const passed =
    runs.every(({ awaitingApproval, status }) => !awaitingApproval && passedStatuses.includes(status)) &&
    runs.some(({ status }) => status === 'SUCCESS');
  return { type: passed ? 'PASSED' : 'PENDING' };
}

/** Advances update requests from the data of the read-only provider synchronization. */
@Injectable()
export class UpdateRequestProgressService {
  private running = false;

  /**
   * Initialize UpdateRequestProgressService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param jobs - Runner that skips background jobs while scheduling is disabled.
   * @param queue - Durable queue used for targeted synchronizations.
   * @param requests - Service cancelling requests without a valid approval.
   * @param transitions - Service applying state changes and creating runner jobs.
   * @param announcements - Service notifying channels about the resulting states.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobRunnerService,
    private readonly queue: ProviderSyncQueueService,
    private readonly requests: UpdateRequestsService,
    private readonly transitions: UpdateRequestTransitionService,
    private readonly announcements: UpdateRequestAnnouncementService,
  ) {}

  /**
   * Advance all active requests and announce the results, unless the previous run is still working.
   *
   * @returns A promise that resolves when the operation completes.
   */
  @Interval(60_000)
  async scheduleProgress(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.jobs.run('update-request-progress', async () => {
        await this.advanceAll();
        await this.announcements.announce();
      });
    } finally {
      this.running = false;
    }
  }

  /**
   * Cancel requests without a valid approval, advance the others, and queue missing synchronizations.
   *
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns A promise that resolves when every active request is checked once.
   */
  async advanceAll(now = new Date()): Promise<void> {
    await this.requests.cancelWithoutAccess();
    const requests = await this.prisma.updateRequest.findMany({
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { id: true },
      where: { pullRequestNumber: { not: null }, state: { in: [...activeUpdateRequestStates] } },
    });
    for (const { id } of requests) {
      const request = await this.prisma.$transaction(async (transaction) => {
        const locked = await this.transitions.lock(transaction, id);
        return locked && ((await this.advance(transaction, locked, now)) ?? locked);
      });
      if (!request || !waitingStates.includes(request.state)) continue;
      const settledAt = request.stateChangedAt.getTime() + checkSettleMs;
      const requiredSince = Math.max(now.getTime() - updateSyncIntervalMs, settledAt <= now.getTime() ? settledAt : 0);
      await this.queue.enqueueOutdatedPullRequests(request.repositoryId, new Date(requiredSince), now);
    }
  }

  /**
   * Apply the synchronized state of the pull request to one locked request.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns The changed request, or null when nothing changed.
   */
  private async advance(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    now: Date,
  ): Promise<UpdateRequest | null> {
    if (!request.pullRequestNumber) return null;
    const [pullRequest, repository] = await Promise.all([
      transaction.pullRequest.findFirst({
        // The branch name proves that the runner reported the pull request of this request.
        where: {
          number: request.pullRequestNumber,
          repositoryId: request.repositoryId,
          sourceBranch: `ezrepo/${request.id}`,
        },
      }),
      transaction.repository.findUniqueOrThrow({
        select: { lastSyncAt: true },
        where: { id: request.repositoryId },
      }),
    ]);
    if (pullRequest?.state === 'MERGED') return this.transitions.apply(transaction, request, { type: 'MERGED' });
    if (pullRequest?.state === 'CLOSED')
      return this.transitions.apply(
        transaction,
        request,
        { type: 'CANCELLED' },
        { cancelReason: 'PULL_REQUEST_CLOSED' },
      );
    if (request.state === UpdateRequestState.AI_REPAIRING) return this.endAbandonedAiRepair(transaction, request, now);
    if (request.state === UpdateRequestState.REPAIRING) return null;

    const synchronizedMs = (repository.lastSyncAt?.getTime() ?? 0) - request.stateChangedAt.getTime();
    if (pullRequest?.headSha && pullRequest.headSha !== request.headSha) {
      if (!(await this.isEarlierCommit(transaction, request, pullRequest.headSha)))
        return this.changeHead(transaction, request, pullRequest.headSha, now);
    } else if (pullRequest) {
      const changed = await this.applyChecks(transaction, request, pullRequest, synchronizedMs);
      if (changed) return changed;
      if ((await this.evaluate(transaction, pullRequest)).type !== 'MISSING') return null;
    }
    return request.state === UpdateRequestState.CHECKING && synchronizedMs >= missingChecksMs
      ? this.transitions.apply(
          transaction,
          request,
          { repairAvailable: false, type: 'CHECKS_FAILED' },
          { failureUrl: null },
        )
      : null;
  }

  /**
   * End an AI attempt whose runner stopped extending the lease. Only one attempt is allowed, so it is not repeated.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns The changed request, or null while the attempt is waiting or running.
   */
  private async endAbandonedAiRepair(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    now: Date,
  ): Promise<UpdateRequest | null> {
    const { count } = await transaction.updateJob.updateMany({
      data: { errorCode: 'TIME_LIMIT', finishedAt: now, leaseExpiresAt: null, status: 'FAILED' },
      where: { kind: 'AI_REPAIR', leaseExpiresAt: { lte: now }, status: 'LEASED', updateRequestId: request.id },
    });
    return count > 0
      ? this.transitions.apply(transaction, request, { repairAvailable: false, type: 'REPAIR_UNSUCCESSFUL' })
      : null;
  }

  /**
   * Move the request according to the checks of its current commit.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param pullRequest - Synchronized pull request with the same head commit.
   * @param synchronizedMs - Time between the last state change and the last synchronization.
   * @returns The changed request, or null when the checks do not decide yet.
   */
  private async applyChecks(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    pullRequest: PullRequest,
    synchronizedMs: number,
  ): Promise<UpdateRequest | null> {
    // After a refused step, the runner already saw a newer commit. Only its synchronization can continue the request.
    if (synchronizedMs < checkSettleMs || (await this.isOutdatedCommit(transaction, request))) return null;
    const checks = await this.evaluate(transaction, pullRequest);
    if (checks.type === 'FAILED') {
      const rule = await this.transitions.findRepairRule(transaction, request);
      return this.transitions.apply(
        transaction,
        request,
        { repairAvailable: rule !== undefined, type: 'CHECKS_FAILED' },
        { failureUrl: checks.failureUrl },
        rule,
      );
    }
    if (checks.type !== 'PASSED') return null;
    return this.transitions.apply(
      transaction,
      request,
      { confirmationRequired: request.updateType === 'MAJOR' || request.aiAttempted, type: 'CHECKS_PASSED' },
      { failureUrl: null },
    );
  }

  /**
   * Bind the request to a new head commit whose checks start from the beginning.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param headSha - New head commit.
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns The changed request.
   */
  private async changeHead(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    headSha: string,
    now: Date,
  ): Promise<UpdateRequest> {
    const data = { failureUrl: null, headSha };
    return (
      (await this.transitions.apply(transaction, request, { type: 'HEAD_CHANGED' }, data)) ??
      transaction.updateRequest.update({ data: { ...data, stateChangedAt: now }, where: { id: request.id } })
    );
  }

  /**
   * Evaluate the newest run of every workflow for the head commit of a pull request.
   *
   * @param transaction - Transaction in which the runs are read.
   * @param pullRequest - Synchronized pull request.
   * @returns The combined result.
   */
  private async evaluate(transaction: Prisma.TransactionClient, pullRequest: PullRequest): Promise<CheckResult> {
    return evaluateChecks(
      await transaction.workflowRun.findMany({
        distinct: ['workflowId', 'scopeKey'],
        orderBy: [{ providerCreatedAt: 'desc' }, { id: 'desc' }],
        select: { awaitingApproval: true, status: true, url: true },
        where: { headSha: pullRequest.headSha, pullRequestId: pullRequest.id },
      }),
    );
  }

  /**
   * Check whether a synchronized commit is older than the one that the runner reported.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param headSha - Head commit known to the synchronization.
   * @returns Whether an earlier step already started from this commit.
   */
  private async isEarlierCommit(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    headSha: string,
  ): Promise<boolean> {
    return (await transaction.updateJob.count({ where: { headSha, updateRequestId: request.id } })) > 0;
  }

  /**
   * Check whether the runner found another head commit than the known one.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @returns Whether a step for the known commit was refused.
   */
  private async isOutdatedCommit(transaction: Prisma.TransactionClient, request: UpdateRequest): Promise<boolean> {
    const refused = await transaction.updateJob.count({
      where: { errorCode: 'HEAD_CHANGED', headSha: request.headSha ?? '', updateRequestId: request.id },
    });
    return refused > 0;
  }
}
