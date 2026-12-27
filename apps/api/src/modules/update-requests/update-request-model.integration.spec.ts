import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';

describe('update request model integration', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => database.cleanup());
  afterAll(async () => {
    await database.cleanup();
    await prisma.$disconnect();
  });

  it('permits one active request per package update and keeps finished ones', async () => {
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
    const version = { manager: 'npm', manifest: 'package.json', packageName: 'ms', updateType: 'PATCH' } as const;
    const update = await prisma.packageUpdate.create({
      data: {
        ...version,
        currentVersion: '2.1.2',
        engineBranch: 'renovate/ms',
        newVersion: '2.1.3',
        repositoryId: repository.id,
      },
    });
    const createRequest = () =>
      prisma.updateRequest.create({
        data: {
          items: {
            create: {
              ...version,
              activePackageUpdateId: update.id,
              fromVersion: '2.1.2',
              packageUpdateId: update.id,
              toVersion: '2.1.3',
            },
          },
          repositoryId: repository.id,
          updateType: 'PATCH',
        },
      });

    const first = await createRequest();
    await expect(createRequest()).rejects.toMatchObject({ code: 'P2002' });

    await prisma.updateRequestItem.updateMany({
      data: { activePackageUpdateId: null },
      where: { updateRequestId: first.id },
    });
    await expect(createRequest()).resolves.toBeDefined();
    expect(await prisma.updateRequest.count()).toBe(2);
  });
});
