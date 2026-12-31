import { execFile } from 'node:child_process';

import { Logger, ServiceUnavailableException } from '@nestjs/common';

import { NotificationDeliveryStatus } from '../../generated/prisma/client.js';
import type { JobRunnerService } from '../../jobs/job-runner.service.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { AppriseDeliveryError } from './apprise-delivery-error.js';
import { AppriseNotificationAdapter } from './apprise-notification.adapter.js';
import type { BrowserPushService } from './browser-push.service.js';
import { NotificationDeliveryService, notificationRetryDelayMs } from './notification-delivery.service.js';

jest.mock('node:child_process', () => ({ execFile: jest.fn() }));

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
    const apprise = { send: jest.fn().mockRejectedValue(new AppriseDeliveryError('CREDENTIALS_REJECTED', 401)) };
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
          error: 'The notification service rejected the credentials (401).',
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

  it.each([
    [
      'a rejected token',
      `Failed to send Telegram notification to 987654321: Unauthorized, error=401.`,
      'The notification service rejected the credentials (401).',
    ],
    ['an unknown failure', 'Something else happened.', 'Apprise notification delivery failed.'],
  ])('stores and logs the same reason without a secret after %s', async (_case, warning, reason) => {
    const url = 'tgram://123456789:SECRET-TOKEN/987654321';
    const output = `2026-12-30 22:00:00,000 - DEBUG - POST URL: ${url}\n2026-12-30 22:00:00,000 - WARNING - ${warning}\n`;
    const run = jest.mocked(execFile).mockImplementation(((...input: unknown[]) => {
      const callback = input.at(-1) as (error: Error) => void;
      callback(Object.assign(new Error(`Command failed: ${url}`), { code: 1, stderr: url, stdout: output }));
    }) as never);
    const logs = (['log', 'warn', 'error', 'debug'] as const).map((level) =>
      jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
    );
    const prisma = {
      notificationDelivery: {
        findMany: jest.fn().mockResolvedValue([
          {
            attempts: [],
            createdAt: new Date('2026-12-30T22:00:00.000Z'),
            id: 'delivery-a',
            kind: 'TEST',
            notificationChannel: { enabled: true, encryptedUrl: 'encrypted', id: 'channel-a', type: 'TELEGRAM' },
          },
        ]),
        updateMany: jest.fn().mockResolvedValue(undefined),
      },
      notificationDeliveryAttempt: { createMany: jest.fn().mockResolvedValue(undefined) },
    };
    try {
      await new NotificationDeliveryService(
        prisma as unknown as PrismaService,
        {} as JobRunnerService,
        new AppriseNotificationAdapter({ decrypt: () => url } as never),
        {} as BrowserPushService,
      ).deliverPending(['delivery-a']);

      expect(run).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(run.mock.calls[0]![1])).not.toContain('SECRET-TOKEN');
      const attempts = prisma.notificationDeliveryAttempt.createMany.mock.calls;
      const updates = prisma.notificationDelivery.updateMany.mock.calls;
      const messages = logs.flatMap((log) => log.mock.calls);
      expect(attempts).toEqual([[{ data: [expect.objectContaining({ error: reason })] }]]);
      expect(updates).toEqual([[expect.objectContaining({ data: expect.objectContaining({ finalError: reason }) })]]);
      expect(messages).toEqual([[`Notification delivery delivery-a failed: ${reason}`]]);
      expect(JSON.stringify([attempts, updates, messages])).not.toMatch(/SECRET-TOKEN|tgram|987654321/);
    } finally {
      run.mockReset();
      logs.forEach((log) => log.mockRestore());
    }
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
    const channelError = 'The notification channel failed.';
    const expiredError = 'All browser push subscriptions of the recipients have expired.';

    /** Deliver one test message and return its stored result and the errors of the new attempts. */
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
        finalError: updateMany.mock.calls[0]![0].data.finalError,
        status: updateMany.mock.calls[0]![0].data.status,
      };
    }

    it.each([
      ['an accepted device', [accepted], 'DELIVERED', [null], null],
      ['an accepted and an expired device', [expired, accepted], 'DELIVERED', [null], null],
      ['only expired devices', [expired, expired], 'FAILED', [expiredError], expiredError],
      ['an accepted and a rejected device', [accepted, rejected], 'FAILED', [null, rejected.error], channelError],
      ['a rejected device', [rejected], 'FAILED', [rejected.error], channelError],
      ['an expired and a rejected device', [expired, rejected], 'FAILED', [rejected.error], channelError],
    ])('stores the result for %s', async (_name, results, status, errors, finalError) => {
      await expect(deliver(results)).resolves.toEqual({ errors, finalError, status });
    });

    it('counts a device that was reached before, even if its subscription is gone', async () => {
      const reached = { attempt: 1, browserPushSubscriptionId: null, deliveredAt: new Date() };
      await expect(deliver([expired], [reached])).resolves.toEqual({
        errors: [],
        finalError: null,
        status: 'DELIVERED',
      });
    });

    it('names a missing registration, but hides unexpected errors', async () => {
      const missing = 'No browser push subscriptions are registered.';
      await expect(deliver(new ServiceUnavailableException(missing))).resolves.toEqual({
        errors: [missing],
        finalError: channelError,
        status: 'FAILED',
      });
      await expect(deliver(new Error('secret'))).resolves.toEqual({
        errors: ['Browser push delivery failed.'],
        finalError: channelError,
        status: 'FAILED',
      });
    });
  });
});
