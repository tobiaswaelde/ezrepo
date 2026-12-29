import { Injectable } from '@nestjs/common';

import { type Prisma, type WorkItem, WorkItemTaskKind, WorkItemTaskStatus } from '../../generated/prisma/client.js';
import { resolveStatusLabels } from '../settings/status-labels.js';

/** Payload of a LABEL task. The label to remove depends on the tasks that end before this one starts. */
export interface LabelTaskPayload extends Prisma.JsonObject {
  /** Null when the status has no label. */
  addLabel: string | null;
}

/** Mirrors the status of an item as a label. ezRepo never derives a status from a label. */
@Injectable()
export class LabelMirrorService {
  /**
   * Ask the runner to show the current status as a label. The task replaces a waiting one of the same item.
   *
   * @param transaction - Transaction that changed the status and holds the lock of the item.
   * @param item - Item with its new status.
   * @param transitionId - Local identifier of the status change.
   * @returns A promise that resolves when the task exists, or when no label has to change.
   */
  async mirror(transaction: Prisma.TransactionClient, item: WorkItem, transitionId: string): Promise<void> {
    await transaction.workItemTask.updateMany({
      data: { finishedAt: new Date(), status: WorkItemTaskStatus.CANCELLED },
      where: { kind: WorkItemTaskKind.LABEL, status: WorkItemTaskStatus.AVAILABLE, workItemId: item.id },
    });
    const repository = await transaction.repository.findUnique({
      select: { labelsEnabledAt: true },
      where: { id: item.repositoryId },
    });
    if (!repository?.labelsEnabledAt) return;

    const settings = await transaction.applicationSettings.findUnique({
      select: { statusLabels: true },
      where: { key: 'global' },
    });
    const addLabel = resolveStatusLabels(settings?.statusLabels)[item.state] || null;
    if (addLabel === item.appliedLabel) {
      // A running task may still set another label.
      const running = await transaction.workItemTask.count({
        where: { kind: WorkItemTaskKind.LABEL, status: WorkItemTaskStatus.LEASED, workItemId: item.id },
      });
      if (running === 0) return;
    }
    const payload: LabelTaskPayload = { addLabel };
    await transaction.workItemTask.create({
      data: { key: transitionId, kind: WorkItemTaskKind.LABEL, payload, workItemId: item.id },
    });
  }
}
