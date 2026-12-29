import { randomUUID } from 'node:crypto';

import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';

import {
  Prisma,
  type UpdateJob,
  UpdateJobErrorCode,
  UpdateJobKind,
  UpdateJobStatus,
  type UpdateRequest,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UpdateRequestTransitionService } from '../update-requests/update-request-transition.service.js';
import { UpdateRequestsService } from '../update-requests/update-requests.service.js';
import { RunnerJobDto, runnerJobInclude, type RunnerJobResultDto } from './dto/runner-job.dto.js';
import { type RunnerAccess, whereRunnerRepository } from './runner-access.js';

const leaseDurationMs = 10 * 60_000;

/** Leases update jobs to external runners and applies their results. */
@Injectable()
export class RunnerJobsService {
  /**
   * Initialize RunnerJobsService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param requests - Service cancelling requests without a valid approval.
   * @param transitions - Service applying state changes and creating runner jobs.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: UpdateRequestsService,
    private readonly transitions: UpdateRequestTransitionService,
  ) {}

  /**
   * Lease the oldest available job of the assigned repositories.
   *
   * An AI repair is never leased twice, because only one attempt is allowed.
   *
   * @param runner - Authenticated runner with the repositories of its token.
   * @param kinds - Kinds of jobs that the caller can perform.
   * @returns The leased job, or null when no job is available.
   */
  async claim(runner: RunnerAccess, kinds: readonly UpdateJobKind[]): Promise<RunnerJobDto | null> {
    const assignments = await this.prisma.runnerRepository.findMany({
      select: { repositoryId: true },
      where: { repository: whereRunnerRepository(runner) },
    });
    await this.requests.cancelWithoutAccess(assignments.map(({ repositoryId }) => repositoryId));

    const now = new Date();
    const lease = { expiresAt: new Date(now.getTime() + leaseDurationMs), id: randomUUID() };
    // Locking the request as well keeps a cancellation from passing a merge that starts at the same time.
    const claimed = await this.prisma.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      UPDATE "update_jobs"
      SET
        "status" = 'LEASED', "leaseId" = ${lease.id}::uuid, "leaseExpiresAt" = ${lease.expiresAt},
        "attempt" = "attempt" + 1, "startedAt" = ${now}, "updatedAt" = ${now}
      WHERE "id" = (
        SELECT "job"."id"
        FROM "update_jobs" AS "job"
        JOIN "update_requests" AS "request" ON "request"."id" = "job"."updateRequestId"
        JOIN "repositories" AS "repository" ON "repository"."id" = "request"."repositoryId"
        JOIN "runner_repositories" AS "assignment" ON "assignment"."repositoryId" = "repository"."id"
        WHERE "assignment"."runnerId" = ${runner.id}::uuid
          ${runner.repositoryIds ? Prisma.sql`AND "repository"."id" = ANY(${runner.repositoryIds}::uuid[])` : Prisma.empty}
          AND "job"."kind"::text IN (${Prisma.join([...kinds])})
          AND "repository"."enabled"
          AND "repository"."updatesEnabled"
          AND (
            "job"."status" = 'AVAILABLE'
            OR ("job"."status" = 'LEASED' AND "job"."leaseExpiresAt" <= ${now} AND "job"."kind" <> 'AI_REPAIR')
          )
        ORDER BY "job"."createdAt", "job"."id"
        LIMIT 1
        FOR UPDATE OF "job", "request" SKIP LOCKED
      )
      RETURNING "id"
    `);
    const [job] = claimed;
    if (!job) return null;
    return RunnerJobDto.fromModel(
      await this.prisma.updateJob.findUniqueOrThrow({ include: runnerJobInclude, where: { id: job.id } }),
      lease,
    );
  }

  /**
   * Extend the lease of a running job.
   *
   * @param runner - Authenticated runner with the repositories of its token.
   * @param id - Local identifier of the job.
   * @param leaseId - Lease received with the job.
   * @returns A promise that resolves when the lease is extended.
   * @throws ConflictException - The lease is wrong or expired.
   */
  async heartbeat(runner: RunnerAccess, id: string, leaseId: string): Promise<void> {
    const now = new Date();
    const extended = await this.prisma.updateJob.updateMany({
      data: { leaseExpiresAt: new Date(now.getTime() + leaseDurationMs) },
      where: {
        id,
        leaseExpiresAt: { gt: now },
        leaseId,
        status: UpdateJobStatus.LEASED,
        updateRequest: { repository: whereRunnerRepository(runner) },
      },
    });
    if (extended.count === 0) throw new ConflictException('The lease is not valid.');
  }

  /**
   * Finish a job and move its request to the next state. Repeating a result changes nothing.
   *
   * @param runner - Authenticated runner with the repositories of its token.
   * @param id - Local identifier of the job.
   * @param result - Reported outcome.
   * @returns A promise that resolves when the result is stored.
   * @throws NotFoundException - The job does not exist or belongs to another runner.
   * @throws ConflictException - The lease is wrong or expired, or the job was cancelled.
   * @throws BadRequestException - The result does not fit the job.
   */
  async finish(runner: RunnerAccess, id: string, result: RunnerJobResultDto): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const visible = await transaction.updateJob.findFirst({
        select: { updateRequestId: true },
        where: { id, updateRequest: { repository: whereRunnerRepository(runner) } },
      });
      const request = visible && (await this.transitions.lock(transaction, visible.updateRequestId));
      const job = request && (await transaction.updateJob.findUnique({ where: { id } }));
      if (!job) throw new NotFoundException('Job not found.');

      if (job.leaseId !== result.leaseId || job.status === UpdateJobStatus.CANCELLED)
        throw new ConflictException('The lease is not valid.');
      if (job.status !== UpdateJobStatus.LEASED) return;
      const now = new Date();
      if (!job.leaseExpiresAt || job.leaseExpiresAt <= now) throw new ConflictException('The lease is not valid.');
      this.assertResult(job, result);

      await transaction.updateJob.update({
        data: {
          errorCode: result.outcome === 'FAILED' ? result.errorCode : null,
          finishedAt: now,
          leaseExpiresAt: null,
          resultHeadSha: result.headSha,
          status: result.outcome,
        },
        where: { id },
      });
      await this.advance(transaction, request, job.kind, result);
    });
  }

  /**
   * Move the request to the state that follows the result.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param kind - Kind of the finished job.
   * @param result - Validated outcome.
   * @returns A promise that resolves when the request is updated.
   */
  private async advance(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    kind: UpdateJobKind,
    result: RunnerJobResultDto,
  ): Promise<void> {
    const headSha = result.headSha ?? undefined;
    const headChanged = result.errorCode === UpdateJobErrorCode.HEAD_CHANGED;
    if (kind === UpdateJobKind.APPLY) {
      if (result.outcome === 'SUCCEEDED')
        await this.transitions.apply(
          transaction,
          request,
          { type: 'PULL_REQUEST_REPORTED' },
          { headSha, pullRequestNumber: String(result.pullRequestNumber) },
        );
      else if (result.outcome === 'NO_CHANGE' || result.errorCode === UpdateJobErrorCode.VERSION_MISMATCH)
        await this.transitions.apply(transaction, request, { type: 'CANCELLED' }, { cancelReason: 'VERSION_MISMATCH' });
      else await this.transitions.apply(transaction, request, { type: 'APPLY_FAILED' });
    } else if (kind === UpdateJobKind.MERGE) {
      // A reported merge does not complete the request. The read-only synchronization must see it first.
      if (result.outcome === 'FAILED')
        await this.transitions.apply(transaction, request, { type: headChanged ? 'HEAD_CHANGED' : 'MERGE_REFUSED' });
    } else if (result.outcome === 'SUCCEEDED' || headChanged) {
      await this.transitions.apply(transaction, request, { type: 'HEAD_CHANGED' }, { headSha });
    } else {
      const rule = await this.transitions.findRepairRule(transaction, request);
      await this.transitions.apply(
        transaction,
        request,
        { repairAvailable: rule !== undefined, type: 'REPAIR_UNSUCCESSFUL' },
        {},
        rule,
      );
    }
  }

  /**
   * Require the fields that belong to an outcome.
   *
   * @param job - Leased job.
   * @param result - Reported outcome.
   * @returns No return value.
   * @throws BadRequestException - The result does not fit the job.
   */
  private assertResult(job: UpdateJob, result: RunnerJobResultDto): void {
    const failed = result.outcome === 'FAILED';
    if (failed !== Boolean(result.errorCode))
      throw new BadRequestException('Exactly failed jobs must have an error code.');
    if (result.outcome !== 'SUCCEEDED') return;
    if (job.kind === UpdateJobKind.APPLY && !result.pullRequestNumber)
      throw new BadRequestException('The pull request number is required.');
    if (job.kind !== UpdateJobKind.MERGE && (!result.headSha || result.headSha === job.headSha))
      throw new BadRequestException('A new head commit is required.');
  }
}
