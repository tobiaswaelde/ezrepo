import { Injectable } from '@nestjs/common';

import { UpdateRequestState } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const batchSize = 100;
const announcedStates: UpdateRequestState[] = [
  UpdateRequestState.AWAITING_MERGE,
  UpdateRequestState.COMPLETED,
  UpdateRequestState.NEEDS_HELP,
];

/** Notifies channels when an update needs a decision or is completed. */
@Injectable()
export class UpdateRequestAnnouncementService {
  /**
   * Initialize UpdateRequestAnnouncementService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param notifications - Service queuing idempotent notification deliveries.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Announce every state once. A crash between both steps repeats the call, but not the message.
   *
   * @returns A promise that resolves when the current batch is announced.
   */
  async announce(): Promise<void> {
    const requests = await this.prisma.updateRequest.findMany({
      orderBy: [{ stateChangedAt: 'asc' }, { id: 'asc' }],
      select: { id: true, repositoryId: true, state: true, stateChangedAt: true },
      take: batchSize,
      where: { announcedAt: null, repository: { enabled: true }, state: { in: announcedStates } },
    });
    for (const request of requests) {
      await this.notifications.emitUpdateRequestEvent(request);
      await this.prisma.updateRequest.updateMany({
        data: { announcedAt: new Date() },
        where: { id: request.id, stateChangedAt: request.stateChangedAt },
      });
    }
  }
}
