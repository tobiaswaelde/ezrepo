import { randomUUID } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { ENV } from '../../config/env.js';
import { Prisma, type RepositorySyncRequest } from '../../generated/prisma/client.js';
import { JobRunnerService } from '../../jobs/job-runner.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { ProviderSyncScope } from './provider-adapter.js';
import { ProviderRequestError } from './provider-request.error.js';
import { providerRetryDecision } from './provider-retry.js';
import type { RepositorySyncProgressUpdate } from './sync-progress.js';
import { ProviderSyncService } from './sync.service.js';

/** Interval in which repositories with a running package update are synchronized. */
export const updateSyncIntervalMs = 5 * 60_000;
const webhookDebounceMs = 15_000;
const queueWorkerIntervalMs = 5_000;
const syncLeaseMs = 60 * 60_000;
const candidateBatchSize = 25;

type QueueDatabase = Prisma.TransactionClient | PrismaService;

interface ClaimedSyncRequest {
  attempt: number;
  generation: number;
  id: string;
  leaseToken: string;
  providerAccountId: string;
  repositoryId: string;
  scopes: ProviderSyncScope[];
}

const allSyncScopes: ProviderSyncScope[] = ['WORKFLOWS', 'ISSUES', 'PULL_REQUESTS', 'ALERTS'];

/** Persists, coalesces, claims, and retries repository synchronization requests. */
@Injectable()
export class ProviderSyncQueueService {
  private readonly logger = new Logger(ProviderSyncQueueService.name);

  /**
   * Initialize ProviderSyncQueueService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param jobs - Runner that prevents overlapping background jobs and disables them in tests.
   * @param sync - Service executing repository synchronization work.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobRunnerService,
    private readonly sync: ProviderSyncService,
  ) {}

  /**
   * Enqueue all enabled repositories for the configured reconciliation interval.
   *
   * @returns A promise that resolves when the operation completes.
   */
  @Interval(ENV.SCHEDULER_SYNC_INTERVAL_SECONDS * 1000)
  async scheduleReconciliation(): Promise<void> {
    await this.jobs.run('provider-sync-enqueue', () => this.enqueueEnabledRepositories());
  }

  /**
   * Process all currently due synchronization requests.
   *
   * @returns A promise that resolves when the operation completes.
   */
  @Interval(queueWorkerIntervalMs)
  async scheduleQueueProcessing(): Promise<void> {
    await this.jobs.run('provider-sync-worker', () => this.processDueRequests());
  }

  /**
   * Persist immediate requests for every enabled tracked repository.
   *
   * @returns A promise that resolves when the operation completes.
   */
  async enqueueEnabledRepositories(): Promise<void> {
    const repositories = await this.prisma.repository.findMany({
      select: { id: true },
      where: { enabled: true, providerAccount: { enabled: true } },
    });
    for (const repository of repositories) await this.enqueueRepository(repository.id, 0);
  }

  /**
   * Enqueue enabled repositories that are not already waiting or running.
   *
   * @returns The number of requests successfully queued.
   */
  async enqueueAvailableRepositories(): Promise<number> {
    const repositories = await this.prisma.repository.findMany({
      select: { id: true },
      where: {
        enabled: true,
        providerAccount: { enabled: true },
        OR: [{ syncRequest: null }, { syncRequest: { status: { in: ['FAILED', 'WARNING'] } } }],
      },
    });
    let queuedCount = 0;
    for (const repository of repositories) {
      if (await this.enqueueRepositorySyncIfAvailable(repository.id)) queuedCount += 1;
    }
    return queuedCount;
  }

  /**
   * Persist an immediate synchronization request for one newly tracked or manually selected repository.
   *
   * @param repositoryId - Local identifier of the tracked repository.
   * @param database - Database client or transaction used for the operation.
   * @returns A promise that resolves when the operation completes.
   */
  async enqueueRepositorySync(repositoryId: string, database: QueueDatabase = this.prisma): Promise<void> {
    await this.enqueueRepository(repositoryId, 0, database);
  }

  /**
   * Enqueue an enabled repository unless it is already waiting or running.
   *
   * @param repositoryId - Local identifier of the tracked repository.
   * @returns Whether a new or failed request was successfully queued.
   * @throws Error - When creating the queue record fails and no concurrent request exists to explain the failure.
   */
  async enqueueRepositorySyncIfAvailable(repositoryId: string): Promise<boolean> {
    const repository = await this.prisma.repository.findFirst({
      select: { id: true, syncRequest: { select: { status: true } } },
      where: {
        id: repositoryId,
        enabled: true,
        providerAccount: { enabled: true },
      },
    });
    if (!repository || (repository.syncRequest && !['FAILED', 'WARNING'].includes(repository.syncRequest.status)))
      return false;

    const requestedAt = new Date();
    if (repository.syncRequest) {
      const updated = await this.prisma.repositorySyncRequest.updateMany({
        data: {
          attempt: 0,
          generation: { increment: 1 },
          lastError: null,
          leaseExpiresAt: null,
          leaseToken: null,
          progressCurrent: null,
          progressPhase: null,
          progressTotal: null,
          requestedAt,
          runAfter: requestedAt,
          startedAt: null,
          status: 'PENDING',
          syncIssues: true,
          syncPullRequests: true,
          syncWorkflows: true,
          syncAlerts: true,
        },
        where: { repositoryId, status: { in: ['FAILED', 'WARNING'] } },
      });
      return updated.count > 0;
    }

    try {
      await this.prisma.repositorySyncRequest.create({
        data: { repositoryId, requestedAt, runAfter: requestedAt },
      });
      return true;
    } catch (error) {
      const existing = await this.prisma.repositorySyncRequest.findUnique({
        select: { id: true },
        where: { repositoryId },
      });
      if (existing) return false;
      throw error;
    }
  }

  /**
   * Persist a debounced request for one enabled tracked repository.
   *
   * @param repositoryId - Local identifier of the tracked repository.
   * @param database - Database client or transaction used for the operation.
   * @param scopes - Repository domains requested for this synchronization.
   * @returns Whether the repository is enabled and its webhook work was queued.
   */
  async enqueueWebhookRepository(
    repositoryId: string,
    database: QueueDatabase = this.prisma,
    scopes: ProviderSyncScope[] = allSyncScopes,
  ): Promise<boolean> {
    const repository = await database.repository.findFirst({
      select: { id: true },
      where: {
        enabled: true,
        id: repositoryId,
        providerAccount: { enabled: true },
      },
    });
    if (!repository) return false;
    await this.enqueueRepository(repository.id, webhookDebounceMs, database, scopes);
    return true;
  }

  /**
   * Queue pull requests and workflows of one repository when their last synchronization is too old.
   *
   * Waiting, running, and recently failed synchronizations are left alone, so repeated calls cause no extra load.
   *
   * @param repositoryId - Local identifier of the tracked repository.
   * @param requiredSince - Time after which the last synchronization must have started.
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns Whether a synchronization was queued.
   */
  async enqueueOutdatedPullRequests(repositoryId: string, requiredSince: Date, now = new Date()): Promise<boolean> {
    const retryBefore = new Date(now.getTime() - updateSyncIntervalMs);
    const repository = await this.prisma.repository.findFirst({
      select: { id: true },
      where: {
        AND: [
          { OR: [{ lastSyncAt: null }, { lastSyncAt: { lt: requiredSince } }] },
          {
            OR: [
              { syncRequest: null },
              { syncRequest: { status: { in: ['FAILED', 'WARNING'] }, updatedAt: { lt: retryBefore } } },
            ],
          },
        ],
        enabled: true,
        id: repositoryId,
        providerAccount: { enabled: true },
      },
    });
    if (!repository) return false;
    await this.enqueueRepository(repository.id, 0, this.prisma, ['PULL_REQUESTS', 'WORKFLOWS']);
    return true;
  }

  /**
   * Claim and execute due requests until no immediately claimable work remains.
   *
   * @returns A promise that resolves when the operation completes.
   */
  async processDueRequests(): Promise<void> {
    await this.prisma.repositorySyncRequest.deleteMany({
      where: {
        OR: [{ repository: { enabled: false } }, { repository: { providerAccount: { enabled: false } } }],
      },
    });

    let claimed: ClaimedSyncRequest | null;
    do {
      claimed = await this.claimNextRequest();
      if (claimed) await this.processClaimedRequest(claimed);
    } while (claimed);
  }

  /**
   * Atomically merge requested scopes into the durable queue while preserving active leases.
   *
   * @param repositoryId - Local identifier of the tracked repository.
   * @param delayMs - Delay in milliseconds before queued work becomes eligible.
   * @param database - Database client or transaction used for the operation.
   * @param scopes - Repository domains requested for this synchronization.
   * @returns A promise that resolves when the operation completes.
   */
  private async enqueueRepository(
    repositoryId: string,
    delayMs: number,
    database: QueueDatabase = this.prisma,
    scopes: ProviderSyncScope[] = allSyncScopes,
  ) {
    const requestedAt = new Date();
    const runAfter = new Date(requestedAt.getTime() + delayMs);
    const id = randomUUID();
    await database.$executeRaw(Prisma.sql`
      INSERT INTO "repository_sync_requests" (
        "id", "createdAt", "updatedAt", "requestedAt", "runAfter", "repositoryId",
        "syncWorkflows", "syncIssues", "syncPullRequests", "syncAlerts"
      )
      VALUES (
        ${id}::uuid, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, ${requestedAt}, ${runAfter}, ${repositoryId}::uuid,
        ${scopes.includes('WORKFLOWS')}, ${scopes.includes('ISSUES')}, ${scopes.includes('PULL_REQUESTS')},
        ${scopes.includes('ALERTS')}
      )
      ON CONFLICT ("repositoryId") DO UPDATE SET
        "updatedAt" = CURRENT_TIMESTAMP,
        "requestedAt" = EXCLUDED."requestedAt",
        "runAfter" = EXCLUDED."runAfter",
        "generation" = "repository_sync_requests"."generation" + 1,
        "syncWorkflows" = "repository_sync_requests"."syncWorkflows" OR EXCLUDED."syncWorkflows",
        "syncIssues" = "repository_sync_requests"."syncIssues" OR EXCLUDED."syncIssues",
        "syncPullRequests" = "repository_sync_requests"."syncPullRequests" OR EXCLUDED."syncPullRequests",
        "syncAlerts" = "repository_sync_requests"."syncAlerts" OR EXCLUDED."syncAlerts",
        "status" = CASE
          WHEN "repository_sync_requests"."status" = 'RUNNING' THEN 'RUNNING'::"RepositorySyncRequestStatus"
          ELSE 'PENDING'::"RepositorySyncRequestStatus"
        END,
        "attempt" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."attempt" ELSE 0 END,
        "lastError" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."lastError" ELSE NULL END,
        "startedAt" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."startedAt" ELSE NULL END,
        "progressPhase" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."progressPhase" ELSE NULL END,
        "progressCurrent" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."progressCurrent" ELSE NULL END,
        "progressTotal" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."progressTotal" ELSE NULL END,
        "leaseToken" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."leaseToken" ELSE NULL END,
        "leaseExpiresAt" = CASE WHEN "repository_sync_requests"."status" = 'RUNNING'
          THEN "repository_sync_requests"."leaseExpiresAt" ELSE NULL END
    `);
  }

  /**
   * Find and claim the next due synchronization request with an available provider account.
   *
   * @returns The first successfully leased request, or null when no candidate can be claimed.
   */
  private async claimNextRequest(): Promise<ClaimedSyncRequest | null> {
    const now = new Date();
    const candidates = await this.prisma.repositorySyncRequest.findMany({
      include: { repository: { select: { providerAccountId: true } } },
      orderBy: [{ runAfter: 'asc' }, { createdAt: 'asc' }],
      take: candidateBatchSize,
      where: {
        OR: [
          { runAfter: { lte: now }, status: 'PENDING' },
          { leaseExpiresAt: { lte: now }, status: 'RUNNING' },
        ],
        repository: {
          enabled: true,
          providerAccount: {
            enabled: true,
            AND: [
              { OR: [{ rateLimitResetAt: null }, { rateLimitResetAt: { lte: now } }] },
              { OR: [{ syncLeaseExpiresAt: null }, { syncLeaseExpiresAt: { lte: now } }] },
            ],
          },
        },
      },
    });

    for (const candidate of candidates) {
      const claimed = await this.claimCandidate(candidate, now);
      if (claimed) return claimed;
    }
    return null;
  }

  /**
   * Acquire account and request leases together before returning executable synchronization work.
   *
   * @param candidate - Candidate record whose eligibility is checked against current state.
   * @param now - Reference time for deterministic time-dependent calculations.
   * @returns The claimed request and owned lease token, or null when either claim loses a race.
   */
  private async claimCandidate(
    candidate: RepositorySyncRequest & { repository: { providerAccountId: string } },
    now: Date,
  ): Promise<ClaimedSyncRequest | null> {
    const leaseToken = randomUUID();
    const leaseExpiresAt = new Date(now.getTime() + syncLeaseMs);
    return this.prisma.transaction(async (transaction) => {
      const accountClaim = await transaction.providerAccount.updateMany({
        data: { syncLeaseExpiresAt: leaseExpiresAt, syncLeaseToken: leaseToken },
        where: {
          enabled: true,
          id: candidate.repository.providerAccountId,
          OR: [{ syncLeaseExpiresAt: null }, { syncLeaseExpiresAt: { lte: now } }],
          AND: [{ OR: [{ rateLimitResetAt: null }, { rateLimitResetAt: { lte: now } }] }],
        },
      });
      if (accountClaim.count === 0) return null;

      const requestClaim = await transaction.repositorySyncRequest.updateMany({
        data: {
          attempt: { increment: 1 },
          leaseExpiresAt,
          leaseToken,
          progressCurrent: null,
          progressPhase: 'LOADING_REPOSITORY',
          progressTotal: null,
          startedAt: now,
          status: 'RUNNING',
        },
        where: {
          id: candidate.id,
          OR: [
            { runAfter: { lte: now }, status: 'PENDING' },
            { leaseExpiresAt: { lte: now }, status: 'RUNNING' },
          ],
        },
      });
      if (requestClaim.count === 0) {
        await this.releaseAccountLease(transaction, candidate.repository.providerAccountId, leaseToken);
        return null;
      }

      return {
        attempt: candidate.attempt + 1,
        generation: candidate.generation,
        id: candidate.id,
        leaseToken,
        providerAccountId: candidate.repository.providerAccountId,
        repositoryId: candidate.repositoryId,
        scopes:
          candidate.syncWorkflows === undefined &&
          candidate.syncIssues === undefined &&
          candidate.syncPullRequests === undefined &&
          candidate.syncAlerts === undefined
            ? allSyncScopes
            : [
                ...(candidate.syncWorkflows ? ['WORKFLOWS' as const] : []),
                ...(candidate.syncIssues ? ['ISSUES' as const] : []),
                ...(candidate.syncPullRequests ? ['PULL_REQUESTS' as const] : []),
                ...(candidate.syncAlerts ? ['ALERTS' as const] : []),
              ],
      };
    });
  }

  /**
   * Execute a leased synchronization request and persist its completion or retry outcome.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @returns A promise that resolves when the operation completes.
   */
  private async processClaimedRequest(request: ClaimedSyncRequest): Promise<void> {
    try {
      await this.sync.syncRepositoryById(request.repositoryId, request.scopes, (update) =>
        this.updateRequestProgress(request, update),
      );
      await this.completeRequest(request);
    } catch (error) {
      await this.failRequest(request, error);
    }
  }

  /**
   * Release synchronization leases and retain work requested during the completed generation.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @returns A promise that resolves when the operation completes.
   */
  private async completeRequest(request: ClaimedSyncRequest): Promise<void> {
    await this.prisma.transaction(async (transaction) => {
      const current = await transaction.repositorySyncRequest.findUnique({ where: { id: request.id } });
      if (current?.leaseToken === request.leaseToken) {
        if (current.generation > request.generation) {
          await transaction.repositorySyncRequest.update({
            data: {
              attempt: 0,
              lastError: null,
              leaseExpiresAt: null,
              leaseToken: null,
              progressCurrent: null,
              progressPhase: null,
              progressTotal: null,
              startedAt: null,
              status: 'PENDING',
            },
            where: { id: request.id },
          });
        } else {
          const warningKinds = await transaction.securityAlertSyncState.findMany({
            select: { kind: true },
            where: { availability: 'UNAVAILABLE', repositoryId: request.repositoryId },
          });
          if (request.scopes.includes('ALERTS') && warningKinds.length > 0) {
            await transaction.repositorySyncRequest.update({
              data: {
                lastError: `Security alerts unavailable: ${warningKinds.map(({ kind }) => kind).join(', ')}.`,
                leaseExpiresAt: null,
                leaseToken: null,
                progressCurrent: null,
                progressPhase: null,
                progressTotal: null,
                status: 'WARNING',
              },
              where: { id: request.id },
            });
          } else {
            await transaction.repositorySyncRequest.delete({ where: { id: request.id } });
          }
        }
      }
      await transaction.providerAccount.updateMany({
        data: { rateLimitResetAt: null, syncLeaseExpiresAt: null, syncLeaseToken: null },
        where: { id: request.providerAccountId, syncLeaseToken: request.leaseToken },
      });
    });
  }

  /**
   * Apply the retry decision while preserving superseding requests and releasing owned leases.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param error - Failure to classify or sanitized message to persist.
   * @returns A promise that resolves when the operation completes.
   */
  private async failRequest(request: ClaimedSyncRequest, error: unknown): Promise<void> {
    const decision = providerRetryDecision(error, request.attempt);
    await this.prisma.transaction(async (transaction) => {
      const current = await transaction.repositorySyncRequest.findUnique({ where: { id: request.id } });
      if (current?.leaseToken === request.leaseToken) {
        const superseded = current.generation > request.generation;
        await transaction.repositorySyncRequest.update({
          data: superseded
            ? {
                attempt: 0,
                lastError: null,
                leaseExpiresAt: null,
                leaseToken: null,
                progressCurrent: null,
                progressPhase: null,
                progressTotal: null,
                startedAt: null,
                status: 'PENDING',
              }
            : {
                lastError: this.failureMessage(error),
                leaseExpiresAt: null,
                leaseToken: null,
                runAfter: decision.runAfter ?? current.runAfter,
                status: decision.retry ? 'PENDING' : 'FAILED',
              },
          where: { id: request.id },
        });
      }
      await transaction.providerAccount.updateMany({
        data: {
          rateLimitResetAt: decision.rateLimitedUntil,
          syncLeaseExpiresAt: null,
          syncLeaseToken: null,
        },
        where: { id: request.providerAccountId, syncLeaseToken: request.leaseToken },
      });
    });
    this.logger.warn(`Queued synchronization failed for repository ${request.repositoryId}.`);
  }

  /**
   * Clear an account lease only when the caller still owns its token.
   *
   * @param database - Database client or transaction used for the operation.
   * @param providerAccountId - Local identifier of the provider account.
   * @param leaseToken - Ownership token required to update or release the active lease.
   * @returns A promise that resolves when the operation completes.
   */
  private async releaseAccountLease(
    database: Prisma.TransactionClient,
    providerAccountId: string,
    leaseToken: string,
  ): Promise<void> {
    await database.providerAccount.updateMany({
      data: { syncLeaseExpiresAt: null, syncLeaseToken: null },
      where: { id: providerAccountId, syncLeaseToken: leaseToken },
    });
  }

  /**
   * Persist progress only for the running request owned by the supplied lease.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param update - Safe progress fields to replace on the active synchronization.
   * @returns A promise that resolves when the operation completes.
   */
  private async updateRequestProgress(
    request: Pick<ClaimedSyncRequest, 'id' | 'leaseToken'>,
    update: RepositorySyncProgressUpdate,
  ): Promise<void> {
    await this.prisma.repositorySyncRequest.updateMany({
      data: {
        progressCurrent: update.current,
        progressPhase: update.phase,
        progressTotal: update.total,
      },
      where: { id: request.id, leaseToken: request.leaseToken, status: 'RUNNING' },
    });
  }

  /**
   * Translate synchronization errors into credential-free queue status messages.
   *
   * @param error - Failure to classify or sanitized message to persist.
   * @returns A credential-free queue failure message.
   */
  private failureMessage(error: unknown): string {
    if (error instanceof ProviderRequestError && error.rateLimited) return 'Provider rate limit reached.';
    if (error instanceof ProviderRequestError && error.status === 401) return 'Provider credentials were rejected.';
    if (error instanceof ProviderRequestError && error.status === 403) return 'Provider permissions are insufficient.';
    if (error instanceof ProviderRequestError) return `Provider request failed with status ${error.status}.`;
    if (error instanceof TypeError) return 'Provider network request failed.';
    return 'Repository synchronization failed.';
  }
}
