import { subject } from '@casl/ability';
import { accessibleBy } from '@casl/prisma';
import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import { validationOptions } from '../../config/http.js';
import type { Prisma, User } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { AuthService } from '../auth/auth.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import type { CreateApiTokenDto, CreatedApiTokenDto } from './api-token.dto.js';
import { ApiTokenService } from './api-token.service.js';

describe('personal API tokens', () => {
  let app: INestApplication;
  let db: PrismaService;
  let service: ApiTokenService;
  let admin: User;
  let viewer: User;
  let manager: User;
  let first: string;
  let second: string;
  const input: CreateApiTokenDto = {
    allRepositories: true,
    name: 'Inbox',
    permissions: ['work-items:read'],
    repositoryIds: [],
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    db = app.get(PrismaService);
    service = app.get(ApiTokenService);
  });
  beforeEach(async () => {
    await new TestDatabaseService(db).cleanup();
    const fixture = new UpdateRequestFixture(db);
    first = (await fixture.createRepository('first')).id;
    second = (await fixture.createRepository('second')).id;
    viewer = await fixture.createUser('viewer', 'VIEWER', [first]);
    manager = await fixture.createUser('manager', 'MANAGER', [first, second]);
    admin = await fixture.createUser('admin', 'SYSTEM_ADMIN');
  });
  afterAll(async () => {
    await new TestDatabaseService(db).cleanup();
    await app.close();
  });

  /** Send a management request using either a session or an API token. */
  async function send(owner: User | string, body?: object, id?: string): Promise<Response> {
    const bearer = typeof owner === 'string' ? owner : (await app.get(AuthService).createSession(owner.id)).accessToken;
    return fetch(`${await app.getUrl()}/api/v1/api-tokens${id ? `/${id}` : ''}`, {
      method: id ? 'DELETE' : body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    });
  }

  it('discloses a secret once and limits listing and revocation to sessions of owners and administrators', async () => {
    const response = await send(viewer, input);
    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const created = (await response.json()) as CreatedApiTokenDto;
    expect(created.token.startsWith('ezrepo_api_')).toBe(true);
    expect(created).not.toHaveProperty('tokenHash');
    const stored = await db.apiToken.findUniqueOrThrow({ where: { id: created.id } });
    expect(JSON.stringify(stored).includes(created.token)).toBe(false);
    expect((await send(created.token)).status).toBe(401);
    expect((await send(created.token, input)).status).toBe(401);
    expect((await send(created.token, undefined, created.id)).status).toBe(401);
    expect(await (await send(manager)).json()).toEqual([]);
    await send(manager, undefined, created.id);
    expect((await service.authenticate(created.token)).repositoryIds).toEqual([first]);
    for (const owner of [viewer, admin]) {
      const listed = (await (await send(owner)).json()) as object[];
      expect(listed).toHaveLength(1);
      expect(listed[0]).not.toHaveProperty('token');
      expect(listed[0]).not.toHaveProperty('tokenHash');
      expect(listed[0]).toMatchObject({ id: created.id, lastUsedAt: expect.any(String) });
    }
    expect((await send(admin, undefined, created.id)).status).toBe(204);
    await expect(service.authenticate(created.token)).rejects.toMatchObject({ status: 401 });
  });

  it('rejects invalid grants, ambiguous scopes, unknown fields and inaccessible repositories', async () => {
    for (const invalid of [
      { permissions: [] },
      { permissions: ['users:read'] },
      { permissions: ['runner:labels'] },
      { name: ' ' },
      { repositoryIds: [first] },
      { allRepositories: false },
      { userId: admin.id },
      { expiresAt: '2020-01-01T12:00:00Z' },
      { allRepositories: 'true' },
    ])
      expect((await send(viewer, { ...input, ...invalid })).status).toBe(400);
    expect((await send(viewer, { ...input, permissions: ['security-alerts:read'] })).status).toBe(403);
    expect((await send(viewer, { ...input, allRepositories: false, repositoryIds: [second] })).status).toBe(403);
    expect(await db.apiToken.count()).toBe(0);
  });

  it.each([
    ['repositories:read', [CaslSubject.Repository]],
    ['workflow-runs:read', [CaslSubject.WorkflowRun]],
    ['work-items:read', [CaslSubject.Issue, CaslSubject.PullRequest, CaslSubject.WorkItem]],
    ['packages:read', [CaslSubject.PackageUpdate, CaslSubject.UpdateRequest]],
    ['security-alerts:read', [CaslSubject.SecurityAlert]],
  ] as const)('limits administrator tokens with %s to the selected reads', async (permission, allowed) => {
    const { token } = await service.create(admin, { ...input, permissions: [permission] });
    const { ability } = await service.authenticate(token);
    for (const resource of Object.values(CaslSubject)) {
      expect(ability.can(CaslAction.Read, resource)).toBe(allowed.some((entry) => entry === resource));
      expect(ability.can(CaslAction.Update, resource)).toBe(false);
    }
  });

  it('restricts queries and immediately follows role and membership changes', async () => {
    const { token } = await service.create(manager, {
      ...input,
      allRepositories: false,
      repositoryIds: [first],
      permissions: ['security-alerts:read', 'work-items:read'],
    });
    const alert = subject(CaslSubject.SecurityAlert, { repositoryId: first });
    const { ability } = await service.authenticate(token);
    expect(ability.can(CaslAction.Read, alert)).toBe(true);
    expect(ability.can(CaslAction.Update, CaslSubject.WorkItem)).toBe(false);
    expect(ability.can(CaslAction.Read, CaslSubject.Repository)).toBe(false);
    const where = accessibleBy(ability, CaslAction.Read).ofType(
      CaslSubject.PullRequest as never,
    ) as Prisma.PullRequestWhereInput;
    expect(await db.pullRequest.findMany({ where, select: { repositoryId: true } })).toEqual([{ repositoryId: first }]);
    await db.user.update({ where: { id: manager.id }, data: { role: 'VIEWER' } });
    expect((await service.authenticate(token)).ability.can(CaslAction.Read, alert)).toBe(false);
    await db.repositoryMembership.deleteMany({ where: { userId: manager.id, repositoryId: first } });
    expect((await service.authenticate(token)).repositoryIds).toEqual([]);
    await db.user.delete({ where: { id: manager.id } });
    await expect(service.authenticate(token)).rejects.toMatchObject({ status: 401 });
  });

  it('refuses expired tokens and owner revocation is idempotent', async () => {
    const { token, id } = await service.create(viewer, {
      ...input,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    await service.authenticate(token);
    await db.apiToken.update({ where: { id }, data: { expiresAt: new Date(0) } });
    await expect(service.authenticate(token)).rejects.toMatchObject({ status: 401 });
    const other = await service.create(viewer, input);
    await service.revoke(viewer, other.id);
    await service.revoke(viewer, other.id);
    await expect(service.authenticate(other.token)).rejects.toMatchObject({ status: 401 });
  });

  it.each(['runner:packages', 'runner:labels', 'runner:agent', 'runner:merge'] as const)(
    'limits %s to a live runner and admin',
    async (permission) => {
      const { runnerId } = await db.runnerRepository.findUniqueOrThrow({ where: { repositoryId: first } });
      const grant = { ...input, runnerId, permissions: [permission] };
      expect((await send(manager, grant)).status).toBe(403);
      expect((await send(admin, { ...grant, allRepositories: false, repositoryIds: [second] })).status).toBe(403);
      const { token } = await service.create(admin, grant);
      const access = await service.authenticate(token);
      expect(access.repositoryIds).toEqual([first]);
      expect(access.permissions).toEqual([permission]);
      expect(access.ability.can(CaslAction.Read, CaslSubject.WorkItem)).toBe(false);
      await db.runnerRepository.deleteMany({ where: { runnerId } });
      expect((await service.authenticate(token)).repositoryIds).toEqual([]);
      await db.user.update({ where: { id: admin.id }, data: { role: 'MANAGER' } });
      await expect(service.authenticate(token)).rejects.toMatchObject({ status: 401 });
      await db.user.update({ where: { id: admin.id }, data: { role: 'SYSTEM_ADMIN' } });
      await db.runner.update({ where: { id: runnerId }, data: { revokedAt: new Date() } });
      await expect(service.authenticate(token)).rejects.toMatchObject({ status: 401 });
    },
  );
});
