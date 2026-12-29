import type { WorkItem, WorkItemState } from '../../generated/prisma/client.js';
import type { JobRunnerService } from '../../jobs/job-runner.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import type { CredentialEncryptionService } from '../../security/credential-encryption.service.js';
import type { AppriseNotificationAdapter } from '../notifications/apprise-notification.adapter.js';
import type { BrowserPushService } from '../notifications/browser-push.service.js';
import { NotificationDeliveryDto } from '../notifications/dto/notification-delivery.dto.js';
import { NotificationChannelUrlService } from '../notifications/notification-channel-url.service.js';
import { NotificationDeliveryService } from '../notifications/notification-delivery.service.js';
import { notificationDeliveryHistoryInclude, NotificationsService } from '../notifications/notifications.service.js';
import { WorkflowFilterService } from '../repositories/workflow-filter.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { WorkItemAnnouncementService } from './work-item-announcement.service.js';

describe('work item announcement integration', () => {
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
  const service = new WorkItemAnnouncementService(prisma, notifications);
  let repositoryId: string;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => {
    await database.cleanup();
    send.mockReset().mockResolvedValue(undefined);
    repositoryId = (await new UpdateRequestFixture(prisma).createRepository('first')).id;
    await prisma.pullRequest.deleteMany();
    await prisma.notificationChannel.createMany({
      data: ['First', 'Second'].map((name) => ({
        encryptedUrl: 'encrypted-url',
        name,
        type: 'NTFY' as const,
        urlScheme: 'ntfys',
      })),
    });
    for (const { id: notificationChannelId } of await prisma.notificationChannel.findMany())
      await prisma.notificationEventSubscription.createMany({
        data: (['WORK_ITEM_ACTION_REQUIRED', 'WORK_ITEM_STATUS_CHANGED'] as const).map((eventType) => ({
          eventType,
          notificationChannelId,
          workflowPatterns: [],
        })),
      });
  });
  afterAll(async () => {
    await database.cleanup();
    await prisma.$disconnect();
  });

  /** Create an issue with an entry in the inbox. */
  async function createItem(state: WorkItemState, overrides: Partial<WorkItem> = {}): Promise<string> {
    const now = new Date();
    const issue = await prisma.issue.create({
      data: {
        number: '42',
        providerCreatedAt: now,
        providerIssueId: '42',
        providerUpdatedAt: now,
        repositoryId,
        state: 'OPEN',
        title: 'Export',
        url: 'https://github.test/42',
      },
    });
    const item = await prisma.workItem.create({
      data: { issueId: issue.id, kind: 'ISSUE', repositoryId, state, ...overrides },
    });
    return item.id;
  }

  it.each([
    ['NEW', 'WORK_ITEM_ACTION_REQUIRED'],
    ['PLANNED', 'WORK_ITEM_ACTION_REQUIRED'],
    ['FAILED', 'WORK_ITEM_ACTION_REQUIRED'],
    ['IN_REVIEW', 'WORK_ITEM_STATUS_CHANGED'],
    ['DONE', 'WORK_ITEM_STATUS_CHANGED'],
  ] as const)('announces %s once per channel with a link to the inbox', async (state, eventType) => {
    const id = await createItem(state);

    await service.announce();
    await service.announce();
    await prisma.workItem.updateMany({ data: { announcedAt: null } });
    await service.announce();

    expect(send).toHaveBeenCalledTimes(2);
    const subjectUrl = expect.stringMatching(new RegExp(`/inbox/${id}$`)) as string;
    for (const call of send.mock.calls)
      expect(call).toContainEqual(expect.objectContaining({ eventType, subject: `#42 Export (${state})`, subjectUrl }));
    const [delivery] = await prisma.notificationDelivery.findMany({ include: notificationDeliveryHistoryInclude });
    expect(NotificationDeliveryDto.fromModel(delivery!)).toMatchObject({
      subjectKind: 'ISSUE',
      subjectTitle: '#42 Export',
      subjectUrl,
    });
  });

  it('announces the same status again after a new change', async () => {
    const id = await createItem('NEW');
    await service.announce();
    await prisma.workItem.update({ data: { announcedAt: null, stateChangedAt: new Date() }, where: { id } });
    await service.announce();
    expect(send).toHaveBeenCalledTimes(4);
  });

  it('stays silent for decisions of users, the first import, and package updates', async () => {
    await createItem('NEW', { announcedAt: new Date() });
    await service.announce();
    const request = await prisma.updateRequest.create({ data: { repositoryId, updateType: 'PATCH' } });
    await prisma.workItem.updateMany({ data: { announcedAt: null, updateRequestId: request.id } });
    await service.announce();
    expect(send).not.toHaveBeenCalled();
    expect(await prisma.notificationDelivery.count()).toBe(0);
  });
});
