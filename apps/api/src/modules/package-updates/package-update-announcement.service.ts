import { Injectable } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { JobRunnerService } from '../../jobs/job-runner.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';

const batchSize = 500;

/** Announces new package versions through the subscribed notification channels. */
@Injectable()
export class PackageUpdateAnnouncementService {
  /**
   * Initialize PackageUpdateAnnouncementService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param jobs - Runner that prevents overlapping background jobs and disables them in tests.
   * @param notifications - Service queuing idempotent notification deliveries.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobRunnerService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Announce updates found since the previous run.
   *
   * @returns A promise that resolves when the operation completes.
   */
  @Interval(60_000)
  async scheduleAnnouncements(): Promise<void> {
    await this.jobs.run('package-update-announcement', () => this.announce());
  }

  /**
   * Notify channels once per repository, package, and new version, even when several manifests declare the package.
   *
   * @returns A promise that resolves when the current batch is announced.
   */
  async announce(): Promise<void> {
    const updates = await this.prisma.packageUpdate.findMany({
      orderBy: [{ createdAt: 'asc' }, { packageName: 'asc' }, { id: 'asc' }],
      take: batchSize,
      where: { announcedAt: null, repository: { enabled: true }, state: 'AVAILABLE' },
    });
    const handled = new Set<string>();
    for (const update of updates) {
      const { manager, newVersion, packageName, repositoryId } = update;
      const version = { manager, newVersion, packageName, repositoryId };
      const key = JSON.stringify(version);
      if (handled.has(key)) continue;
      handled.add(key);
      const announced = await this.prisma.packageUpdate.count({ where: { ...version, announcedAt: { not: null } } });
      if (announced === 0) await this.notifications.emitPackageUpdateEvent(update);
      await this.prisma.packageUpdate.updateMany({
        data: { announcedAt: new Date() },
        where: { ...version, announcedAt: null },
      });
    }
  }
}
