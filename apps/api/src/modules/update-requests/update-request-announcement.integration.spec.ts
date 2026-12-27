import type { UpdateRequestState } from '../../generated/prisma/client.js';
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
import { UpdateRequestAnnouncementService } from './update-request-announcement.service.js';
import { UpdateRequestFixture } from './update-request.fixture.js';

describe('update request announcement integration', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);
  const send = jest.fn();
  const notifications = new NotificationsService(
    prisma,
    {} as CredentialEncryptionService,
    new WorkflowFilterService(),
    new NotificationDeliveryService(
      prisma,
      {} as JobRunnerService,
      { send } as unknown as AppriseNotificationAdapter,
      {} as BrowserPushService,
    ),
    new NotificationChannelUrlService(),
    {} as BrowserPushService,
  );
  const service = new UpdateRequestAnnouncementService(prisma, notifications);
  let repositoryId: string;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => {
    await database.cleanup();
    send.mockReset().mockResolvedValue(undefined);
    repositoryId = (await new UpdateRequestFixture(prisma).createRepository('first')).id;
    await prisma.notificationChannel.create({
      data: {
        encryptedUrl: 'encrypted-url',
        eventSubscriptions: {
          create: [
            { eventType: 'UPDATE_ACTION_REQUIRED', workflowPatterns: [] },
            { eventType: 'UPDATE_COMPLETED', workflowPatterns: [] },
          ],
        },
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

  /** Create a request with one item per package. */
  async function createRequest(state: UpdateRequestState, ...packages: string[]): Promise<string> {
    const item = { manager: 'npm', manifest: 'package.json', updateType: 'PATCH' as const };
    const { id } = await prisma.updateRequest.create({
      data: {
        items: {
          create: packages.map((packageName) => ({ ...item, fromVersion: '1.0.0', packageName, toVersion: '1.0.1' })),
        },
        repositoryId,
        state,
        updateType: 'PATCH',
      },
    });
    return id;
  }

  it.each([
    ['NEEDS_HELP', 'UPDATE_ACTION_REQUIRED'],
    ['AWAITING_MERGE', 'UPDATE_ACTION_REQUIRED'],
    ['COMPLETED', 'UPDATE_COMPLETED'],
  ] as const)('announces %s once with a link to the update', async (state, eventType) => {
    const id = await createRequest(state, 'alpha');

    await service.announce();
    await service.announce();
    await prisma.updateRequest.updateMany({ data: { announcedAt: null } });
    await service.announce();

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]).toContainEqual(
      expect.objectContaining({
        eventType,
        subject: 'alpha 1.0.0 → 1.0.1',
        subjectUrl: expect.stringMatching(new RegExp(`/updates/${id}$`)) as string,
      }),
    );
  });

  it('announces the same state again after the request left it', async () => {
    const id = await createRequest('AWAITING_MERGE', 'alpha', 'beta');
    await service.announce();
    await prisma.updateRequest.update({ data: { announcedAt: null, stateChangedAt: new Date() }, where: { id } });
    await service.announce();

    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]).toContainEqual(expect.objectContaining({ subject: '2 package updates' }));
  });

  it.each(['QUEUED', 'CHECKING', 'MERGING', 'CANCELLED'] as const)('stays silent for %s', async (state) => {
    await createRequest(state, 'alpha');
    await service.announce();
    expect(send).not.toHaveBeenCalled();
  });
});
