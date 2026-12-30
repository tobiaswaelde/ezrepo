const mockSendNotification = jest.fn();

jest.mock('web-push', () => ({
  WebPushError: jest.requireActual<typeof import('web-push')>('web-push').WebPushError,
  sendNotification: mockSendNotification,
}));

jest.mock('../../config/env.js', () => ({
  ENV: {
    WEB_PUSH_VAPID_PRIVATE_KEY: 'vapid-private-key',
    WEB_PUSH_VAPID_PUBLIC_KEY: 'vapid-public-key',
    WEB_PUSH_VAPID_SUBJECT: 'mailto:admin@example.com',
  },
}));

import { ForbiddenException, Logger, ServiceUnavailableException } from '@nestjs/common';
import { WebPushError } from 'web-push';

import type { PrismaService } from '../../prisma/prisma.service.js';
import type { CredentialEncryptionService } from '../../security/credential-encryption.service.js';
import { BrowserPushService } from './browser-push.service.js';
import type { NotificationContent } from './notification-channel-adapter.js';

describe('BrowserPushService', () => {
  function createService(existingUserId?: string) {
    const prisma = {
      browserPushSubscription: {
        findUnique: jest.fn().mockResolvedValue(existingUserId ? { userId: existingUserId } : null),
        upsert: jest.fn().mockResolvedValue(undefined),
      },
    };
    const credentials = { encrypt: jest.fn((value: string) => `encrypted:${value}`) };
    return {
      credentials,
      prisma,
      service: new BrowserPushService(
        prisma as unknown as PrismaService,
        credentials as unknown as CredentialEncryptionService,
      ),
    };
  }

  it('encrypts browser endpoint and key material before persistence', async () => {
    const { credentials, prisma, service } = createService();
    await service.register('user-a', {
      endpoint: 'https://push.example.com/subscription',
      keys: { auth: 'auth-secret', p256dh: 'public-key' },
    });

    expect(credentials.encrypt).toHaveBeenCalledTimes(3);
    expect(prisma.browserPushSubscription.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        create: expect.objectContaining({
          encryptedAuth: 'encrypted:auth-secret',
          encryptedEndpoint: 'encrypted:https://push.example.com/subscription',
          encryptedP256dh: 'encrypted:public-key',
          userId: 'user-a',
        }),
      }),
    );
  });

  it('does not transfer an existing endpoint between users', async () => {
    const { service } = createService('user-b');
    await expect(
      service.register('user-a', {
        endpoint: 'https://push.example.com/subscription',
        keys: { auth: 'auth-secret', p256dh: 'public-key' },
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('identifies the devices of the user by the hash of their endpoint', async () => {
    const findMany = jest.fn().mockResolvedValue([{ endpointHash: 'hash-1' }, { endpointHash: 'hash-2' }]);
    const service = new BrowserPushService(
      { browserPushSubscription: { findMany } } as unknown as PrismaService,
      {} as CredentialEncryptionService,
    );

    await expect(service.status('user-a')).resolves.toEqual({
      available: true,
      endpointHashes: ['hash-1', 'hash-2'],
      publicKey: 'vapid-public-key',
      subscriptionCount: 2,
    });
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ select: { endpointHash: true }, where: { userId: 'user-a' } }),
    );
  });

  describe('sendToUser', () => {
    const payload = {
      eventType: 'WORKFLOW_RUN_FAILED',
      repository: 'example/shop',
      subject: 'Deploy',
      subjectUrl: 'https://example.com/runs/1',
    } as unknown as NotificationContent;
    const secrets = ['push.example.com', 'auth-secret', 'public-key', 'private-key', 'answer of the push service'];
    let logs: jest.SpyInstance[];

    function createSubscription(id: string) {
      return {
        encryptedAuth: `${id}-auth-secret`,
        encryptedEndpoint: `https://push.example.com/${id}`,
        encryptedP256dh: `${id}-public-key`,
        id,
        userId: 'user-a',
      };
    }

    function createSender(ids: string[]) {
      const prisma = {
        browserPushSubscription: {
          deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
          findMany: jest.fn().mockResolvedValue(ids.map(createSubscription)),
        },
      };
      const credentials = { decrypt: (value: string) => value };
      const service = new BrowserPushService(
        prisma as unknown as PrismaService,
        credentials as unknown as CredentialEncryptionService,
      );
      return { prisma, service };
    }

    function rejectWithStatus(status: number): void {
      mockSendNotification.mockRejectedValueOnce(
        new WebPushError('Received unexpected response code', status, {}, secrets[4]!, secrets[0]!),
      );
    }

    beforeEach(() => {
      mockSendNotification.mockReset().mockResolvedValue({ statusCode: 201 });
      logs = (['log', 'warn', 'error'] as const).map((level) =>
        jest.spyOn(Logger.prototype, level).mockImplementation(() => undefined),
      );
    });

    afterEach(() => {
      const logged = JSON.stringify(logs.map(({ mock }) => mock.calls));
      for (const secret of secrets) expect(logged).not.toContain(secret);
      jest.restoreAllMocks();
    });

    it('sends the notification with the keys of the device and of the server', async () => {
      const { service } = createSender(['device-1']);

      await expect(service.sendToUser('user-a', payload, new Set())).resolves.toEqual([
        { delivered: true, error: null, recordAttempt: true, subscriptionId: 'device-1' },
      ]);

      const [subscription, body, options] = mockSendNotification.mock.calls[0]!;
      expect(subscription).toEqual({
        endpoint: 'https://push.example.com/device-1',
        keys: { auth: 'device-1-auth-secret', p256dh: 'device-1-public-key' },
      });
      expect(JSON.parse(body)).toEqual({
        body: 'example/shop\nDeploy',
        title: 'WORKFLOW_RUN_FAILED',
        url: 'https://example.com/runs/1',
      });
      expect(options.vapidDetails).toEqual({
        privateKey: 'vapid-private-key',
        publicKey: 'vapid-public-key',
        subject: 'mailto:admin@example.com',
      });
    });

    it.each([404, 410])('removes a subscription that expired with status %i without reaching it', async (status) => {
      const { prisma, service } = createSender(['device-1', 'device-2']);
      rejectWithStatus(status);

      await expect(service.sendToUser('user-a', payload, new Set())).resolves.toEqual([
        { delivered: false, error: null, recordAttempt: false, subscriptionId: 'device-1' },
        { delivered: true, error: null, recordAttempt: true, subscriptionId: 'device-2' },
      ]);
      expect(prisma.browserPushSubscription.deleteMany).toHaveBeenCalledTimes(1);
      expect(prisma.browserPushSubscription.deleteMany).toHaveBeenCalledWith({ where: { id: 'device-1' } });
      expect(logs[0]).toHaveBeenCalledWith(expect.stringContaining(`status ${status}`));
    });

    it('logs the status of a rejected notification and keeps the subscription', async () => {
      const { prisma, service } = createSender(['device-1']);
      rejectWithStatus(403);

      const error = 'Browser push delivery failed with status 403.';
      await expect(service.sendToUser('user-a', payload, new Set())).resolves.toEqual([
        { delivered: false, error, recordAttempt: true, subscriptionId: 'device-1' },
      ]);
      expect(prisma.browserPushSubscription.deleteMany).not.toHaveBeenCalled();
      expect(logs[1]).toHaveBeenCalledWith('Browser push for subscription device-1 failed with status 403.');
    });

    it.each([
      [Object.assign(new Error('connect push.example.com'), { code: 'ECONNREFUSED' }), 'code ECONNREFUSED'],
      [Object.assign(new Error('private-key'), { code: 'https://push.example.com' }), 'an unexpected error'],
      [new Error('auth-secret'), 'an unexpected error'],
    ])('describes a failure without an answer (%#)', async (failure, reason) => {
      const { service } = createSender(['device-1']);
      mockSendNotification.mockRejectedValueOnce(failure);

      const [result] = await service.sendToUser('user-a', payload, new Set());
      expect(result!.error).toBe(`Browser push delivery failed with ${reason}.`);
      expect(logs[1]).toHaveBeenCalledWith(`Browser push for subscription device-1 failed with ${reason}.`);
    });

    it('rejects a message for a user without devices, unless a device was reached before', async () => {
      const { service } = createSender([]);
      await expect(service.sendToUser('user-a', payload, new Set())).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      await expect(service.sendToUser('user-a', payload, new Set(['device-1']))).resolves.toEqual([]);
    });
  });
});
