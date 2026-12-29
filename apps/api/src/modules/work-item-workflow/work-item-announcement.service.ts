import { Injectable } from '@nestjs/common';

import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const batchSize = 100;

/** Notifies channels about status changes that no user made. */
@Injectable()
export class WorkItemAnnouncementService {
  /**
   * Initialize WorkItemAnnouncementService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param notifications - Service queuing idempotent notification deliveries.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Announce every automatic change once. A crash between both steps repeats the call, but not the message.
   *
   * Pull requests of package updates have their own events and are left out.
   *
   * @returns A promise that resolves when the current batch is announced.
   */
  async announce(): Promise<void> {
    const items = await this.prisma.workItem.findMany({
      orderBy: [{ stateChangedAt: 'asc' }, { id: 'asc' }],
      select: {
        id: true,
        issueId: true,
        pullRequestId: true,
        repositoryId: true,
        state: true,
        stateChangedAt: true,
      },
      take: batchSize,
      where: { announcedAt: null, repository: { enabled: true }, updateRequestId: null },
    });
    for (const item of items) {
      await this.notifications.emitWorkItemEvent(item);
      // A newer change keeps its own announcement.
      await this.prisma.workItem.updateMany({
        data: { announcedAt: new Date() },
        where: { id: item.id, stateChangedAt: item.stateChangedAt },
      });
    }
  }
}
