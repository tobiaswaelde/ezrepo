import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { PackageUpdateDto, PackageUpdateOverviewDto } from './dto/package-update.dto.js';
import { SecurityUpdateService } from './security-update.service.js';

interface Page {
  items: PackageUpdateDto[];
  meta: { itemCount: number };
}

describe('package updates integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;
  let repositoryIds: Record<string, string>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1/package-updates`;
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    const account = await prisma.providerAccount.create({
      data: { displayName: 'GitHub', encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
    });
    repositoryIds = {};
    for (const name of ['managed', 'viewed', 'hidden']) {
      const repository = await prisma.repository.create({
        data: {
          name,
          owner: 'ezrepo',
          providerAccountId: account.id,
          providerRepositoryId: name,
          url: `https://github.test/ezrepo/${name}`,
        },
      });
      repositoryIds[name] = repository.id;
      await prisma.packageInventory.create({
        data: {
          capturedAt: name === 'viewed' ? new Date(Date.now() - 49 * 3_600_000) : new Date(),
          commitSha: 'b5ab70aeb9274603c505be0f7f0f8813ca90a7ab',
          repositoryId: repository.id,
        },
      });
      await prisma.packageUpdate.createMany({
        data: [
          createUpdate(repository.id, 'alpha', { updateType: 'MAJOR' }),
          createUpdate(repository.id, 'gone', { state: 'GONE' }),
          createUpdate(repository.id, 'zeta', { fixesSecurityAlert: true }),
        ],
      });
    }
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Build one persisted update. */
  function createUpdate(
    repositoryId: string,
    packageName: string,
    overrides: Partial<Prisma.PackageUpdateCreateManyInput> = {},
  ): Prisma.PackageUpdateCreateManyInput {
    return {
      currentVersion: '1.0.0',
      engineBranch: `renovate/${packageName}`,
      manager: 'npm',
      manifest: 'package.json',
      newVersion: '1.0.1',
      packageName,
      repositoryId,
      updateType: 'PATCH',
      ...overrides,
    };
  }

  /** Create a user who manages one repository and views another, and return a session token. */
  async function signIn(role: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER', memberships = true): Promise<string> {
    const user = await prisma.user.create({ data: { passwordHash: 'hash', role, username: role.toLowerCase() } });
    if (memberships)
      await prisma.repositoryMembership.createMany({
        data: [
          { repositoryId: repositoryIds['managed']!, role: 'MANAGER', userId: user.id },
          { repositoryId: repositoryIds['viewed']!, role: 'VIEWER', userId: user.id },
        ],
      });
    return (await app.get(AuthService).createSession(user.id)).accessToken;
  }

  /** Send one authenticated query. */
  function get(token: string, path = ''): Promise<Response> {
    return fetch(`${baseUrl}${path}`, { headers: { authorization: `Bearer ${token}` } });
  }

  /** Encode a structured filter as a query string. */
  function where(filter: object): string {
    return `?where=${encodeURIComponent(JSON.stringify(filter))}`;
  }

  /** Read one page and describe its items as repository and package names. */
  async function list(token: string, query = ''): Promise<string[]> {
    const response = await get(token, query);
    expect(response.status).toBe(200);
    return ((await response.json()) as Page).items.map((item) => `${item.repositoryName}/${item.packageName}`);
  }

  it('lists only available updates of member repositories with readable security updates first', async () => {
    const token = await signIn('MANAGER');
    const page = (await (await get(token)).json()) as Page;

    expect(page.meta.itemCount).toBe(4);
    expect(page.items[0]).toMatchObject({
      fixesSecurityAlert: true,
      packageName: 'zeta',
      repositoryName: 'managed',
      repositoryOwner: 'ezrepo',
    });
    expect(page.items.slice(1).map(({ packageName }) => packageName)).toEqual(['alpha', 'alpha', 'zeta']);
    expect(page.items[3]).toMatchObject({ fixesSecurityAlert: null, repositoryName: 'viewed' });
    expect(JSON.stringify(page)).not.toContain('renovate/');
  });

  it('keeps the order complete across pages', async () => {
    const token = await signIn('SYSTEM_ADMIN', false);
    const all = await list(token);

    const pages = await Promise.all([1, 2, 3, 4].map((page) => list(token, `?page=${page}&perPage=2`)));

    expect(all).toHaveLength(6);
    expect(all.slice(0, 3).every((name) => name.endsWith('/zeta'))).toBe(true);
    expect(pages.flat()).toEqual(all);
  });

  it('filters, sorts, and selects fields', async () => {
    const token = await signIn('MANAGER');

    expect(await list(token, where({ repositoryId: repositoryIds['viewed'], updateType: 'MAJOR' }))).toEqual([
      'viewed/alpha',
    ]);
    expect(await list(token, where({ packageName: { contains: 'ALP', mode: 'insensitive' } }))).toHaveLength(2);
    expect((await list(token, `?orderBy=${encodeURIComponent('[{"packageName":"desc"}]')}`))[3]).toMatch(/alpha$/);
    const page = (await (await get(token, '?fields=packageName,newVersion')).json()) as Page;
    expect(page.items[0]).toEqual({ newVersion: '1.0.1', packageName: 'zeta' });
  });

  it('does not reveal security updates without access to alerts', async () => {
    const token = await signIn('MANAGER');

    expect(await list(token, where({ fixesSecurityAlert: true }))).toEqual(['managed/zeta']);
    expect(await list(token, where({ NOT: { fixesSecurityAlert: true } }))).toContain('viewed/zeta');
    expect((await get(token, `?orderBy=${encodeURIComponent('[{"fixesSecurityAlert":"desc"}]')}`)).status).toBe(400);
    expect((await get(token, where({ repository: { securityAlerts: { some: { state: 'OPEN' } } } }))).status).toBe(400);
    expect((await get(token, where({ OR: [{ engineBranch: 'x' }] }))).status).toBe(400);
  });

  it('hides everything without membership, authentication, or tracking', async () => {
    const token = await signIn('VIEWER', false);
    expect(await list(token)).toEqual([]);
    expect(await (await get(token, '/overview')).json()).toMatchObject({ available: 0, inventories: [] });
    expect((await fetch(baseUrl)).status).toBe(401);

    await prisma.repository.updateMany({ data: { enabled: false } });
    expect(await list(await signIn('SYSTEM_ADMIN', false))).toEqual([]);
  });

  it('summarizes visible updates and outdated inventories', async () => {
    const manager = (await (await get(await signIn('MANAGER'), '/overview')).json()) as PackageUpdateOverviewDto;
    expect(manager).toMatchObject({ available: 4, major: 2, managers: ['npm'], security: 1 });
    expect(manager.inventories.map(({ outdated, repositoryName }) => [repositoryName, outdated])).toEqual([
      ['managed', false],
      ['viewed', true],
    ]);

    const viewer = (await (await get(await signIn('VIEWER'), '/overview')).json()) as PackageUpdateOverviewDto;
    expect(viewer).toMatchObject({ available: 4, security: null });
  });

  it('marks updates that fix open alerts and removes the marker afterwards', async () => {
    const repositoryId = repositoryIds['managed']!;
    const service = app.get(SecurityUpdateService);
    await prisma.securityAlert.create({
      data: {
        ecosystem: 'npm',
        fixedVersion: '1.0.1',
        kind: 'DEPENDENCY',
        manifest: 'pnpm-lock.yaml',
        packageName: 'alpha',
        providerAlertId: '1',
        providerCreatedAt: new Date(),
        providerUpdatedAt: new Date(),
        repositoryId,
        severity: 'HIGH',
        state: 'OPEN',
        title: 'Example',
        providerUrl: 'https://github.test/alert/1',
      },
    });
    const marked = async () =>
      (await prisma.packageUpdate.findMany({ where: { fixesSecurityAlert: true, repositoryId } })).map(
        ({ packageName }) => packageName,
      );

    await service.refresh(repositoryId);
    expect(await marked()).toEqual(['alpha']);

    await prisma.securityAlert.updateMany({ data: { state: 'RESOLVED' } });
    await service.refresh(repositoryId);
    expect(await marked()).toEqual([]);
    expect(await prisma.packageUpdate.count({ where: { fixesSecurityAlert: true } })).toBe(2);
  });
});
