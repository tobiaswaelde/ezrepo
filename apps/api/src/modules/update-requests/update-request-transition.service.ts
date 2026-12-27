import { Injectable } from '@nestjs/common';

import {
  type Prisma,
  UpdateJobKind,
  UpdateJobStatus,
  type UpdateRequest,
  UpdateRequestState,
} from '../../generated/prisma/client.js';
import { finalUpdateRequestStates, nextUpdateRequestState, type UpdateRequestEvent } from './update-request-state.js';

type TransitionData = Pick<
  Prisma.UpdateRequestUncheckedUpdateInput,
  'aiAttempted' | 'cancelReason' | 'failureUrl' | 'headSha' | 'pullRequestNumber'
>;

const openJobStatuses: UpdateJobStatus[] = [UpdateJobStatus.AVAILABLE, UpdateJobStatus.LEASED];

/** Applies state changes of update requests together with the runner jobs they cause. */
@Injectable()
export class UpdateRequestTransitionService {
  /**
   * Lock a request, so that concurrent changes run one after the other.
   *
   * @param transaction - Transaction that holds the lock until it ends.
   * @param id - Local identifier of the update request.
   * @returns The current request, or null when it does not exist.
   */
  async lock(transaction: Prisma.TransactionClient, id: string): Promise<UpdateRequest | null> {
    await transaction.$queryRaw`SELECT "id" FROM "update_requests" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return transaction.updateRequest.findUnique({ where: { id } });
  }

  /**
   * Move a locked request to the state that follows an event.
   *
   * Open jobs of the previous state are cancelled, and the job of the next state is created once.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @param event - Fact reported by a user, the runner, or the provider synchronization.
   * @param data - Further request fields that change with the event.
   * @param repairRule - Rule of the next repair job; required when the next state is REPAIRING.
   * @returns The changed request, or null when the event is not allowed in the current state.
   */
  async apply(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    event: UpdateRequestEvent,
    data: TransitionData = {},
    repairRule?: string,
  ): Promise<UpdateRequest | null> {
    const state = nextUpdateRequestState(request.state, event);
    if (!state) return null;

    const now = new Date();
    const final = finalUpdateRequestStates.includes(state);
    await transaction.updateJob.updateMany({
      data: { finishedAt: now, status: UpdateJobStatus.CANCELLED },
      where: { status: { in: openJobStatuses }, updateRequestId: request.id },
    });
    if (final) await this.releasePackageUpdates(transaction, request.id, state);
    const changed = await transaction.updateRequest.update({
      data: { ...data, announcedAt: null, finishedAt: final ? now : null, state, stateChangedAt: now },
      where: { id: request.id },
    });
    if (state === UpdateRequestState.REPAIRING && repairRule)
      await this.createJob(transaction, changed, UpdateJobKind.REPAIR, repairRule);
    if (state === UpdateRequestState.AI_REPAIRING) await this.createJob(transaction, changed, UpdateJobKind.AI_REPAIR);
    if (state === UpdateRequestState.MERGING) await this.createJob(transaction, changed, UpdateJobKind.MERGE);
    return changed;
  }

  /**
   * Find the next repair rule that this request has not used yet.
   *
   * @param transaction - Transaction that holds the lock of the request.
   * @param request - Locked update request.
   * @returns The name of the rule, or undefined when every configured rule ran.
   */
  async findRepairRule(
    transaction: Prisma.TransactionClient,
    request: Pick<UpdateRequest, 'id' | 'repositoryId'>,
  ): Promise<string | undefined> {
    const [assignment, jobs] = await Promise.all([
      transaction.runnerRepository.findUnique({ where: { repositoryId: request.repositoryId } }),
      transaction.updateJob.findMany({
        select: { repairRule: true },
        where: { kind: UpdateJobKind.REPAIR, updateRequestId: request.id },
      }),
    ]);
    const used = new Set(jobs.map(({ repairRule }) => repairRule));
    return assignment?.repairRules.find((rule) => !used.has(rule));
  }

  /**
   * Create a job, or make the same job available again after an unsuccessful attempt.
   *
   * @param transaction - Transaction that changes the request.
   * @param request - Request the job belongs to.
   * @param kind - Action the runner performs.
   * @param repairRule - Name of the repair rule, or an empty string for other kinds.
   * @returns A promise that resolves when the job is available.
   */
  private async createJob(
    transaction: Prisma.TransactionClient,
    request: UpdateRequest,
    kind: UpdateJobKind,
    repairRule = '',
  ): Promise<void> {
    const identity = { headSha: request.headSha ?? '', kind, repairRule, updateRequestId: request.id };
    await transaction.updateJob.upsert({
      create: identity,
      update: {
        errorCode: null,
        finishedAt: null,
        leaseExpiresAt: null,
        leaseId: null,
        status: UpdateJobStatus.AVAILABLE,
      },
      where: { updateRequestId_kind_repairRule_headSha: identity },
    });
  }

  /**
   * Allow new requests for the package updates of a finished request.
   *
   * @param transaction - Transaction that finishes the request.
   * @param requestId - Local identifier of the finished request.
   * @param state - Final state of the request.
   * @returns A promise that resolves when the package updates are released.
   */
  private async releasePackageUpdates(
    transaction: Prisma.TransactionClient,
    requestId: string,
    state: UpdateRequestState,
  ): Promise<void> {
    // The next inventory confirms the applied versions. Until then, the update must not be offered again.
    if (state === UpdateRequestState.COMPLETED)
      await transaction.packageUpdate.updateMany({
        data: { state: 'GONE' },
        where: { activeRequestItem: { updateRequestId: requestId } },
      });
    await transaction.updateRequestItem.updateMany({
      data: { activePackageUpdateId: null },
      where: { updateRequestId: requestId },
    });
  }
}
