import { Injectable } from '@nestjs/common';

import {
  type Prisma,
  type WorkItem,
  WorkItemState,
  WorkItemStateReason,
  WorkItemTaskKind,
  WorkItemTaskStatus,
} from '../../generated/prisma/client.js';
import { LabelMirrorService } from './label-mirror.service.js';
import { nextWorkItemState, type WorkItemEvent } from './work-item-state.js';

/** Content covered by an approval. Commit and target branch are set only for pull requests. */
export type ApprovedContent = Pick<WorkItem, 'approvedFingerprint' | 'approvedHeadSha' | 'approvedTargetBranch'>;

const withoutApproval: ApprovedContent = {
  approvedFingerprint: null,
  approvedHeadSha: null,
  approvedTargetBranch: null,
};

/** Cause of a status change, and fields that change with it. */
export interface WorkItemChange {
  /** Content that the user approved. Other changes keep or remove the previous one. */
  approved?: ApprovedContent;
  /** Decision of a user. Changes without a decision are announced. */
  decisionId?: string;
  reason?: WorkItemStateReason;
}

/** Statuses without a valid approval. */
const unapprovedStates: WorkItemState[] = [WorkItemState.NEW, WorkItemState.REJECTED, WorkItemState.DONE];

/** Applies status changes of work items together with their history. */
@Injectable()
export class WorkItemTransitionService {
  /**
   * Initialize WorkItemTransitionService with its required dependencies.
   *
   * @param labels - Service mirroring the status as a label.
   */
  constructor(private readonly labels: LabelMirrorService) {}

  /**
   * Create the item of a new issue or pull request together with its first status.
   *
   * @param transaction - Transaction that persists the issue or pull request.
   * @param data - Relations of the item.
   * @param baseline - Whether the item belongs to the first synchronization, which announces and labels nothing.
   * @returns A promise that resolves when the item exists.
   */
  async create(
    transaction: Prisma.TransactionClient,
    data: Prisma.WorkItemUncheckedCreateInput,
    baseline: boolean,
  ): Promise<void> {
    const reason = WorkItemStateReason.FOUND;
    const item = await transaction.workItem.create({
      data: { ...data, announcedAt: baseline ? new Date() : null, stateReason: reason },
    });
    const { id } = await transaction.workItemTransition.create({
      data: { reason, toState: item.state, workItemId: item.id },
    });
    if (!baseline) await this.labels.mirror(transaction, item, id);
  }

  /**
   * Lock an item, so that concurrent changes run one after the other.
   *
   * @param transaction - Transaction that holds the lock until it ends.
   * @param id - Local identifier of the work item.
   * @returns The current item, or null when it does not exist.
   */
  async lock(transaction: Prisma.TransactionClient, id: string): Promise<WorkItem | null> {
    await transaction.$queryRaw`SELECT "id" FROM "work_items" WHERE "id" = ${id}::uuid FOR UPDATE`;
    return transaction.workItem.findUnique({ where: { id } });
  }

  /**
   * Move a locked item to the status that follows an event, and cancel the work that belongs to the previous status.
   *
   * @param transaction - Transaction that holds the lock of the item.
   * @param item - Locked work item.
   * @param event - Decision of a user, or fact reported by the runner or the provider synchronization.
   * @param change - Cause of the change.
   * @returns The changed item, or null when the event is not allowed in the current status.
   */
  async apply(
    transaction: Prisma.TransactionClient,
    item: WorkItem,
    event: WorkItemEvent,
    change: WorkItemChange,
  ): Promise<WorkItem | null> {
    const state = nextWorkItemState(item.kind, item.state, event);
    if (!state) return null;

    const now = new Date();
    // Labels only mirror a status. A runner learns about other cancelled tasks with its next request.
    await transaction.workItemTask.updateMany({
      data: { finishedAt: now, leaseExpiresAt: null, status: WorkItemTaskStatus.CANCELLED },
      where: {
        kind: { not: WorkItemTaskKind.LABEL },
        status: { in: [WorkItemTaskStatus.AVAILABLE, WorkItemTaskStatus.LEASED] },
        workItemId: item.id,
      },
    });
    const transition = await transaction.workItemTransition.create({
      data: {
        decisionId: change.decisionId,
        fromState: item.state,
        reason: change.reason,
        toState: state,
        workItemId: item.id,
      },
    });
    const changed = await transaction.workItem.update({
      data: {
        ...(unapprovedStates.includes(state) ? withoutApproval : change.approved),
        announcedAt: change.decisionId ? now : null,
        state,
        stateChangedAt: now,
        stateReason: change.reason ?? null,
      },
      where: { id: item.id },
    });
    await this.labels.mirror(transaction, changed, transition.id);
    return changed;
  }
}
