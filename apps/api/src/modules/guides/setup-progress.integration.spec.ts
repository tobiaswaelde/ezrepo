import type { Repository } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { SetupProgressService } from './setup-progress.service.js';

describe('setup progress', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);
  const progress = new SetupProgressService(prisma);
  const empty = {
    providerAccount: false,
    repository: false,
    targetRepositoryId: null,
    webhookConfigured: false,
    webhookReceived: false,
  };
  let created = 0;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => database.cleanup());
  afterAll(async () => {
    await database.cleanup();
    await prisma.onModuleDestroy();
  });

  /** Create a provider account. */
  async function createAccount(enabled = true): Promise<string> {
    const account = await prisma.providerAccount.create({
      data: { displayName: 'GitHub', enabled, encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
    });
    return account.id;
  }

  /** Create a repository that is newer than all others. */
  async function createRepository(
    providerAccountId: string,
    name: string,
    options: { enabled?: boolean; received?: boolean; secret?: boolean } = {},
  ): Promise<Repository> {
    created += 1;
    return prisma.repository.create({
      data: {
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, created)),
        enabled: options.enabled ?? true,
        encryptedWebhookSecret: options.secret ? 'encrypted-secret' : null,
        name,
        owner: 'ezrepo',
        providerAccountId,
        providerRepositoryId: name,
        url: `https://github.test/ezrepo/${name}`,
        webhookDeliveries: options.received ? { create: { deliveryId: name, event: 'push' } } : undefined,
      },
    });
  }

  it('follows each step of a new installation', async () => {
    expect(await progress.get()).toEqual(empty);

    const account = await createAccount();
    expect(await progress.get()).toEqual({ ...empty, providerAccount: true });

    const { id } = await createRepository(account, 'first');
    const added = { ...empty, providerAccount: true, repository: true, targetRepositoryId: id };
    expect(await progress.get()).toEqual(added);

    await prisma.repository.update({ data: { encryptedWebhookSecret: 'encrypted-secret' }, where: { id } });
    expect(await progress.get()).toEqual({ ...added, webhookConfigured: true });

    await prisma.webhookDelivery.create({ data: { deliveryId: '1', event: 'ping', repositoryId: id } });
    expect(await progress.get()).toEqual({
      ...added,
      targetRepositoryId: null,
      webhookConfigured: true,
      webhookReceived: true,
    });
  });

  it('ignores disabled accounts and repositories', async () => {
    const account = await createAccount(false);
    await createRepository(account, 'disabled', { enabled: false, received: true, secret: true });
    expect(await progress.get()).toEqual(empty);
  });

  it('chooses the repository that waits for its first delivery, then the newest without a secret', async () => {
    const account = await createAccount();
    await createRepository(account, 'finished', { received: true, secret: true });
    await createRepository(account, 'older');
    const newest = await createRepository(account, 'newest');
    expect((await progress.get()).targetRepositoryId).toBe(newest.id);

    const waiting = await createRepository(account, 'waiting', { secret: true });
    await createRepository(account, 'last');
    expect((await progress.get()).targetRepositoryId).toBe(waiting.id);
  });

  it('is complete for an existing installation and contains no secret', async () => {
    const account = await createAccount();
    await createRepository(account, 'finished', { received: true, secret: true });
    const result = await progress.get();
    expect(result).toEqual({
      providerAccount: true,
      repository: true,
      targetRepositoryId: null,
      webhookConfigured: true,
      webhookReceived: true,
    });
    expect(JSON.stringify(result)).not.toContain('encrypted');
  });
});
