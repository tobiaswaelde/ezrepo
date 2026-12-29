import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { ApiTokenService } from '../api-tokens/api-token.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { RunnerDto } from './dto/runner.dto.js';
import { createRunnerWithToken } from './runner-token.fixture.js';

describe('runner integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let baseUrl: string;
  let adminToken: string;
  let managerToken: string;
  let repositoryIds: string[];

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1`;
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    const account = await prisma.providerAccount.create({
      data: { displayName: 'GitHub', encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
    });
    repositoryIds = [];
    for (const name of ['first', 'second']) {
      const repository = await prisma.repository.create({
        data: {
          name,
          owner: 'ezrepo',
          providerAccountId: account.id,
          providerRepositoryId: name,
          url: `https://github.test/ezrepo/${name}`,
        },
      });
      repositoryIds.push(repository.id);
    }
    adminToken = await signIn('SYSTEM_ADMIN');
    managerToken = await signIn('MANAGER');
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Create a user with the supplied role and return an application session token. */
  async function signIn(role: 'MANAGER' | 'SYSTEM_ADMIN'): Promise<string> {
    const user = await prisma.user.create({ data: { passwordHash: 'hash', role, username: role.toLowerCase() } });
    return (await app.get(AuthService).createSession(user.id)).accessToken;
  }

  /** Send one JSON request with a bearer token. */
  function send(token: string, method: string, path: string, body?: unknown): Promise<Response> {
    return fetch(`${baseUrl}${path}`, {
      body: body === undefined ? undefined : JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      method,
    });
  }

  /** Register a runner for the supplied repositories. */
  async function createRunner(ids: string[]): Promise<RunnerDto> {
    const response = await send(adminToken, 'POST', '/runners', { name: 'n8n', repositoryIds: ids });
    expect(response.status).toBe(201);
    return (await response.json()) as RunnerDto;
  }

  it('registers a runner without a credential and accepts an API token for it', async () => {
    const runner = await createRunner([repositoryIds[0]!]);
    expect(runner).toMatchObject({ lastSeenAt: null, tokenPrefix: null });
    expect(JSON.stringify(runner)).not.toMatch(/ezrepo_|tokenHash/);

    const admin = await prisma.user.findFirstOrThrow({ where: { role: 'SYSTEM_ADMIN' } });
    const { token } = await app.get(ApiTokenService).create(admin, {
      allRepositories: true,
      name: 'n8n',
      permissions: ['runner:packages'],
      repositoryIds: [],
      runnerId: runner.id,
    });
    expect((await send(token, 'GET', '/runner/repositories')).status).toBe(200);
    expect((await send(adminToken, 'DELETE', `/runners/${runner.id}`)).status).toBe(204);
    expect((await send(token, 'GET', '/runner/repositories')).status).toBe(401);
  });

  it('never lists the hash of an existing runner token', async () => {
    await createRunnerWithToken(prisma, 'n8n', []);
    const listed = await (await send(adminToken, 'GET', '/runners')).text();
    expect(listed).toContain('ezrepo_runner_');
    expect(listed).not.toContain('tokenHash');
  });

  it('returns only assigned repositories and records the contact', async () => {
    const { id, token } = await createRunnerWithToken(prisma, 'n8n', [repositoryIds[0]!]);

    const response = await send(token, 'GET', '/runner/repositories');

    await expect(response.json()).resolves.toEqual([
      { baseUrl: null, id: repositoryIds[0], name: 'first', owner: 'ezrepo', providerType: 'GITHUB' },
    ]);
    expect((await prisma.runner.findUniqueOrThrow({ where: { id } })).lastSeenAt).toBeInstanceOf(Date);
  });

  it('accepts runner tokens only on the runner API', async () => {
    const { token } = await createRunnerWithToken(prisma, 'n8n', []);

    for (const path of ['/runners', '/repositories', '/auth/me', '/notification-channels'])
      expect((await send(token, 'GET', path)).status).toBe(401);
    expect((await send(adminToken, 'GET', '/runner/repositories')).status).toBe(401);
  });

  it('rejects a revoked token and releases its repositories', async () => {
    const { id, token } = await createRunnerWithToken(prisma, 'n8n', repositoryIds);

    expect((await send(adminToken, 'DELETE', `/runners/${id}`)).status).toBe(204);

    expect((await send(token, 'GET', '/runner/repositories')).status).toBe(401);
    await createRunner(repositoryIds);
  });

  it('replaces assignments but keeps a repository on one runner', async () => {
    const first = await createRunner([repositoryIds[0]!]);
    const second = await createRunner([]);
    await prisma.runnerRepository.updateMany({ data: { repairRules: ['add-changeset'] } });

    const conflict = await send(adminToken, 'PATCH', `/runners/${second.id}`, { repositoryIds });
    expect(conflict.status).toBe(409);
    const extended = await send(adminToken, 'PATCH', `/runners/${first.id}`, { repositoryIds });
    await expect(extended.json()).resolves.toMatchObject({
      name: 'n8n',
      repositories: [
        { name: 'first', repairRules: ['add-changeset'] },
        { name: 'second', repairRules: [] },
      ],
    });
    const missing = await send(adminToken, 'PATCH', `/runners/${first.id}`, { repositoryIds: [crypto.randomUUID()] });
    expect(missing.status).toBe(400);
  });

  it('limits administration to system administrators', async () => {
    const { id } = await createRunner([]);

    expect((await send(managerToken, 'GET', '/runners')).status).toBe(403);
    expect((await send(managerToken, 'POST', '/runners', { name: 'x', repositoryIds: [] })).status).toBe(403);
    expect((await send(managerToken, 'PATCH', `/runners/${id}`, { name: 'x' })).status).toBe(403);
    expect((await send(managerToken, 'DELETE', `/runners/${id}`)).status).toBe(403);
  });
});
