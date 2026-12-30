import { ServiceUnavailableException } from '@nestjs/common';

import { NotificationDeliveryStatus } from '../../generated/prisma/client.js';
import type { JobRunnerService } from '../../jobs/job-runner.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AppriseNotificationAdapter } from './apprise-notification.adapter.js';
import type { BrowserPushService } from './browser-push.service.js';
import { NotificationDeliveryService, notificationRetryDelayMs } from './notification-delivery.service.js';

describe('NotificationDeliveryService', () => {
  it('uses bounded exponential retry delays', () => {
    expect(notificationRetryDelayMs(1)).toBe(60_000);
    expect(notificationRetryDelayMs(2)).toBe(120_000);
    expect(notificationRetryDelayMs(10)).toBe(60 * 60_000);
  });

  it('records a failed attempt and schedules a retry without resending completed channels', async () => {
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockResolvedValue([
          {
            attempts: [],
            id: 'delivery-a',
            eventType: 'WORKFLOW_RUN_FAILED',
            issue: null,
            kind: 'EVENT',
            notificationChannel: {
              encryptedUrl: 'encrypted-url',
              enabled: true,
              id: 'channel-a',
              recipients: [],
              type: 'CUSTOM_APPRISE',
            },
            pullRequest: null,
            repository: {
              name: 'ezrepo',
              owner: 'ezrepo',
              providerAccount: { providerType: 'GITHUB' },
            },
            workflowRun: {
              completedAt: new Date('2026-08-26T12:00:00.000Z'),
              durationMs: 60_000,
              status: 'FAILED',
              url: 'https://github.com/ezrepo/ezrepo/actions/runs/1',
              workflowName: 'Test',
            },
          },
        ]),
        updateMany: jest.fn().mockResolvedValue(undefined),
      },
      notificationDeliveryAttempt: { createMany: jest.fn().mockResolvedValue(undefined) },
    };
    const apprise = { send: jest.fn().mockRejectedValue(new Error('Apprise notification delivery failed.')) };
    const service = new NotificationDeliveryService(
      prisma as unknown as PrismaService,
      {} as JobRunnerService,
      apprise as unknown as AppriseNotificationAdapter,
      { sendToUser: jest.fn() } as unknown as BrowserPushService,
    );

    await service.deliverPending(['delivery-a']);

    expect(prisma.notificationDeliveryAttempt.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          attempt: 1,
          error: 'Apprise notification delivery failed.',
          notificationChannelId: 'channel-a',
          notificationDeliveryId: 'delivery-a',
        }),
      ],
    });
    expect(prisma.notificationDelivery.updateMany).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: NotificationDeliveryStatus.PENDING }),
      where: { id: { in: ['delivery-a'] } },
    });
  });

  it('excludes browser devices that succeeded during an earlier retry attempt', async () => {
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockResolvedValue([
          {
            attempts: [
              {
                attempt: 1,
                browserPushSubscriptionId: 'subscription-success',
                deliveredAt: new Date('2026-09-13T10:00:00.000Z'),
                notificationChannelId: 'channel-push',
              },
              {
                attempt: 1,
                browserPushSubscriptionId: 'subscription-retry',
                deliveredAt: null,
                notificationChannelId: 'channel-push',
              },
            ],
            id: 'delivery-push',
            eventType: 'WORKFLOW_RUN_FAILED',
            issue: null,
            kind: 'EVENT',
            notificationChannel: {
              enabled: true,
              id: 'channel-push',
              recipients: [{ user: { id: 'user-a', username: 'user' } }],
              type: 'BROWSER_PUSH',
            },
            pullRequest: null,
            repository: {
              name: 'ezrepo',
              owner: 'ezrepo',
              providerAccount: { providerType: 'GITHUB' },
            },
            workflowRun: {
              completedAt: new Date('2026-09-13T10:00:00.000Z'),
              durationMs: 60_000,
              status: 'FAILED',
              url: 'https://github.com/ezrepo/ezrepo/actions/runs/1',
              workflowName: 'Test',
            },
          },
        ]),
        updateMany: jest.fn().mockResolvedValue(undefined),
      },
      notificationDeliveryAttempt: { createMany: jest.fn().mockResolvedValue(undefined) },
    };
    const browserPush = {
      sendToUser: jest
        .fn()
        .mockResolvedValue([
          { delivered: true, error: null, recordAttempt: true, subscriptionId: 'subscription-retry' },
        ]),
    };
    const service = new NotificationDeliveryService(
      prisma as unknown as PrismaService,
      {} as JobRunnerService,
      { send: jest.fn() } as unknown as AppriseNotificationAdapter,
      browserPush as unknown as BrowserPushService,
    );

    await service.deliverPending(['delivery-push']);

    expect(browserPush.sendToUser).toHaveBeenCalledWith(
      'user-a',
      expect.any(Object),
      new Set(['subscription-success']),
    );
    expect(prisma.notificationDeliveryAttempt.createMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          attempt: 2,
          browserPushSubscriptionId: 'subscription-retry',
          deliveredAt: expect.any(Date),
        }),
      ],
    });
    expect(prisma.notificationDelivery.updateMany).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: NotificationDeliveryStatus.DELIVERED }),
      where: { id: { in: ['delivery-push'] } },
    });
  });

  it('builds security-alert payloads only from normalized safe fields', async () => {
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockResolvedValue([
          {
            attempts: [],
            createdAt: new Date('2026-09-29T00:00:00Z'),
            eventType: 'SECRET_ALERT_OPENED',
            id: 'delivery-alert',
            issue: null,
            kind: 'EVENT',
            notificationChannel: {
              encryptedUrl: 'encrypted-url',
              enabled: true,
              id: 'channel-a',
              recipients: [],
              type: 'CUSTOM_APPRISE',
            },
            pullRequest: null,
            repository: {
              name: 'ezrepo',
              owner: 'ezrepo',
              providerAccount: { providerType: 'GITHUB' },
            },
            securityAlert: { providerUrl: 'https://github.test/alert/1', title: 'GitHub token' },
            workflowRun: null,
          },
        ]),
        updateMany: jest.fn().mockResolvedValue(undefined),
      },
      notificationDeliveryAttempt: { createMany: jest.fn().mockResolvedValue(undefined) },
    };
    const apprise = { send: jest.fn().mockResolvedValue(undefined) };
    const service = new NotificationDeliveryService(
      prisma as unknown as PrismaService,
      {} as JobRunnerService,
      apprise as unknown as AppriseNotificationAdapter,
      { sendToUser: jest.fn() } as unknown as BrowserPushService,
    );

    await service.deliverPending(['delivery-alert']);

    expect(apprise.send).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        eventType: 'SECRET_ALERT_OPENED',
        subject: 'GitHub token',
        subjectUrl: 'https://github.test/alert/1',
      }),
    );
  });

  describe('browser push results', () => {
    const accepted = { delivered: true, error: null, recordAttempt: true, subscriptionId: 'accepted' };
    const expired = { delivered: false, error: null, recordAttempt: false, subscriptionId: 'expired' };
    const rejected = {
      delivered: false,
      error: 'Browser push delivery failed with status 403.',
      recordAttempt: true,
      subscriptionId: 'rejected',
    };
    const expiredError = 'All browser push subscriptions of the recipients have expired.';

    /** Deliver one test message and return its stored status and the errors of the new attempts. */
    async function deliver(results: object[] | Error, attempts: object[] = []) {
      const createMany = jest.fn().mockResolvedValue(undefined);
      const updateMany = jest.fn().mockResolvedValue(undefined);
      const prisma = {
        notificationDelivery: {
          findMany: jest.fn().mockResolvedValue([
            {
              attempts,
              id: 'delivery-push',
              kind: 'TEST',
              notificationChannel: {
                enabled: true,
                id: 'channel-push',
                recipients: [{ user: { id: 'user-a', username: 'user' } }],
                type: 'BROWSER_PUSH',
              },
            },
          ]),
          updateMany,
        },
        notificationDeliveryAttempt: { createMany },
      };
      const sendToUser =
        results instanceof Error ? jest.fn().mockRejectedValue(results) : jest.fn().mockResolvedValue(results);
      const service = new NotificationDeliveryService(
        prisma as unknown as PrismaService,
        {} as JobRunnerService,
        {} as AppriseNotificationAdapter,
        { sendToUser } as unknown as BrowserPushService,
      );
      await service.deliverPending(['delivery-push']);
      return {
        errors: createMany.mock.calls.map(([{ data }]) => data[0].error),
        status: updateMany.mock.calls[0]![0].data.status,
      };
    }

    it.each([
      ['an accepted device', [accepted], 'DELIVERED', [null]],
      ['an accepted and an expired device', [expired, accepted], 'DELIVERED', [null]],
      ['only expired devices', [expired, expired], 'FAILED', [expiredError]],
      ['an accepted and a rejected device', [accepted, rejected], 'FAILED', [null, rejected.error]],
      ['a rejected device', [rejected], 'FAILED', [rejected.error]],
    ])('stores the result for %s', async (_name, results, status, errors) => {
      await expect(deliver(results)).resolves.toEqual({ errors, status });
    });

    it('counts a device that was reached before, even if its subscription is gone', async () => {
      const reached = { attempt: 1, browserPushSubscriptionId: null, deliveredAt: new Date() };
      await expect(deliver([expired], [reached])).resolves.toEqual({ errors: [], status: 'DELIVERED' });
    });

    it('names a missing registration, but hides unexpected errors', async () => {
      const missing = 'No browser push subscriptions are registered.';
      await expect(deliver(new ServiceUnavailableException(missing))).resolves.toEqual({
        errors: [missing],
        status: 'FAILED',
      });
      await expect(deliver(new Error('secret'))).resolves.toEqual({
        errors: ['Browser push delivery failed.'],
        status: 'FAILED',
      });
    });
  });
});
