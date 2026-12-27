import type { Prisma } from '../../generated/prisma/client.js';
import type { JobRunnerService } from '../../jobs/job-runner.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import type { CredentialEncryptionService } from '../../security/credential-encryption.service.js';
import type { AppriseNotificationAdapter } from '../notifications/apprise-notification.adapter.js';
import type { BrowserPushService } from '../notifications/browser-push.service.js';
import { NotificationChannelUrlService } from '../notifications/notification-channel-url.service.js';
import { NotificationDeliveryService } from '../notifications/notification-delivery.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { WorkflowFilterService } from '../repositories/workflow-filter.service.js';
import { PackageUpdateAnnouncementService } from './package-update-announcement.service.js';

describe('package update announcement integration', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);
  const send = jest.fn();
  const deliveries = new NotificationDeliveryService(
    prisma,
    {} as JobRunnerService,
    { send } as unknown as AppriseNotificationAdapter,
    {} as BrowserPushService,
  );
  const notifications = new NotificationsService(
    prisma,
    {} as CredentialEncryptionService,
    new WorkflowFilterService(),
    deliveries,
    new NotificationChannelUrlService(),
    {} as BrowserPushService,
  );
  const service = new PackageUpdateAnnouncementService(prisma, {} as JobRunnerService, notifications);
  let repositoryId: string;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => {
    await database.cleanup();
    send.mockReset().mockResolvedValue(undefined);
    const account = await prisma.providerAccount.create({
      data: { displayName: 'GitHub', encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
    });
    const repository = await prisma.repository.create({
      data: {
        name: 'first',
        owner: 'ezrepo',
        providerAccountId: account.id,
        providerRepositoryId: 'first',
        url: 'https://github.test/ezrepo/first',
      },
    });
    repositoryId = repository.id;
    await prisma.notificationChannel.create({
      data: {
        encryptedUrl: 'encrypted-url',
        eventSubscriptions: { create: { eventType: 'PACKAGE_UPDATE_AVAILABLE', workflowPatterns: [] } },
        name: 'Updates',
        type: 'NTFY',
        urlScheme: 'ntfys',
      },
    });
  });
  afterAll(async () => {
    await database.cleanup();
    await prisma.$disconnect();
  });

  /** Persist one update that no channel knows yet. */
  async function addUpdate(manifest: string, overrides: Partial<Prisma.PackageUpdateUncheckedCreateInput> = {}) {
    await prisma.packageUpdate.create({
      data: {
        currentVersion: '4.6.3',
        engineBranch: 'renovate/nuxt',
        manager: 'npm',
        manifest,
        newVersion: '4.6.4',
        packageName: 'nuxt',
        repositoryId,
        updateType: 'PATCH',
        ...overrides,
      },
    });
  }

  it('announces a version once although several manifests declare it', async () => {
    await addUpdate('apps/web/package.json');
    await addUpdate('docs/package.json', { currentVersion: '4.6.2' });

    await service.announce();
    await addUpdate('package.json');
    await service.announce();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventType: 'PACKAGE_UPDATE_AVAILABLE',
        repository: 'ezrepo/first',
        subject: 'nuxt 4.6.3 → 4.6.4',
        subjectUrl: expect.stringMatching(new RegExp(`/updates\\?repositoryId=${repositoryId}$`)),
      }),
    );
    expect(await prisma.packageUpdate.count({ where: { announcedAt: null } })).toBe(0);
  });

  it('announces each version and stays silent about baseline, gone, and untracked updates', async () => {
    await addUpdate('a', { announcedAt: new Date() });
    await addUpdate('b');
    await addUpdate('c', { newVersion: '5.0.0', updateType: 'MAJOR' });
    await addUpdate('d', { newVersion: '6.0.0', state: 'GONE' });

    await prisma.repository.updateMany({ data: { enabled: false } });
    await service.announce();
    expect(send).not.toHaveBeenCalled();

    await prisma.repository.updateMany({ data: { enabled: true } });
    await service.announce();
    expect(await prisma.notificationDelivery.findMany({ select: { deduplicationKey: true } })).toEqual([
      { deduplicationKey: `package-update:${repositoryId}:npm:nuxt:5.0.0` },
    ]);
  });

  it('does not start a second run while one is still active', async () => {
    let finish!: () => void;
    const run = jest.fn().mockReturnValueOnce(new Promise<void>((resolve) => (finish = resolve)));
    const scheduled = new PackageUpdateAnnouncementService(
      prisma,
      { run } as unknown as JobRunnerService,
      notifications,
    );

    const first = scheduled.scheduleAnnouncements();
    await scheduled.scheduleAnnouncements();
    expect(run).toHaveBeenCalledTimes(1);

    finish();
    await first;
    await scheduled.scheduleAnnouncements();
    expect(run).toHaveBeenCalledTimes(2);
  });
});
