import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AppModule } from '../../app.module.js';
import { ENV } from '../../config/env.js';
import { validationOptions } from '../../config/http.js';
import type { User, UserRole } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { ApiTokenService } from '../api-tokens/api-token.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { canUseGuide, guideAccess } from './guide-keys.js';

describe('guide states', () => {
  let app: INestApplication;
  let db: PrismaService;
  let fixture: UpdateRequestFixture;
  let viewer: User;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    jest.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
    app = module.createNestApplication({ logger: false });
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    db = app.get(PrismaService);
    fixture = new UpdateRequestFixture(db);
  });
  beforeEach(async () => {
    await new TestDatabaseService(db).cleanup();
    viewer = await fixture.createUser('viewer', 'VIEWER');
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await new TestDatabaseService(db).cleanup();
    await app.close();
  });

  /** Call a route below the own guides with the session of a user. */
  async function call(user: User, method = 'GET', path = '', body?: object): Promise<Response> {
    const token = new JwtService({ secret: ENV.AUTH_JWT_SECRET }).sign(
      { authVersion: user.authVersion, sub: user.id },
      { issuer: ENV.AUTH_JWT_ISSUER },
    );
    return send(token, method, path, body);
  }

  /** Call a route below the own guides with any credential. */
  async function send(token: string, method = 'GET', path = '', body?: object): Promise<Response> {
    return fetch(`${await app.getUrl()}/api/v1/auth/me/guides${path}`, {
      body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      method,
    });
  }

  /** Store a result and return the answer. */
  async function save(status: string, version = 1, key = 'dashboard'): Promise<unknown> {
    const response = await call(viewer, 'PUT', `/${key}`, { status, version });
    expect(response.status).toBe(200);
    return response.json();
  }

  it('starts without results and with the automatic start', async () => {
    const response = await call(viewer);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ autoStart: true, states: [] });
  });

  it('keeps a finished guide finished', async () => {
    expect(await save('SKIPPED')).toEqual({ key: 'dashboard', status: 'SKIPPED', version: 1 });
    expect(await save('SKIPPED')).toEqual({ key: 'dashboard', status: 'SKIPPED', version: 1 });
    expect(await save('COMPLETED')).toEqual({ key: 'dashboard', status: 'COMPLETED', version: 1 });
    expect(await save('SKIPPED', 2)).toEqual({ key: 'dashboard', status: 'COMPLETED', version: 2 });
    expect(await save('COMPLETED', 1, 'inbox')).toEqual({ key: 'inbox', status: 'COMPLETED', version: 1 });
    expect(await db.userGuideState.count()).toBe(2);
  });

  it('never decreases the version', async () => {
    await save('SKIPPED', 3);
    expect(await save('COMPLETED', 2)).toEqual({ key: 'dashboard', status: 'COMPLETED', version: 3 });
  });

  it('stores parallel requests once with the furthest result', async () => {
    await Promise.all(
      Array.from({ length: 12 }, (_, index) => save(index % 3 === 0 ? 'COMPLETED' : 'SKIPPED', (index % 4) + 1)),
    );
    expect(await db.userGuideState.findMany({ select: { status: true, version: true } })).toEqual([
      { status: 'COMPLETED', version: 4 },
    ]);
  });

  it.each([
    { status: 'COMPLETED' },
    { status: 'COMPLETED', version: 0 },
    { status: 'COMPLETED', version: 1.5 },
    { status: 'PAUSED', version: 1 },
    { status: 'COMPLETED', userId: 'another', version: 1 },
  ])('refuses the invalid result %j', async (body) => {
    expect((await call(viewer, 'PUT', '/dashboard', body)).status).toBe(400);
    expect(await db.userGuideState.count()).toBe(0);
  });

  it('stores results only for known guides of the own role', async () => {
    const manager = await fixture.createUser('manager', 'MANAGER');
    const admin = await fixture.createUser('admin', 'SYSTEM_ADMIN');
    const body = { status: 'COMPLETED', version: 1 };
    const status = async (user: User, key: string) => (await call(user, 'PUT', `/${key}`, body)).status;

    for (const key of ['unknown', 'constructor', 'toString', 'alerts-code', 'setup', 'users'])
      expect([key, await status(viewer, key)]).toEqual([key, 404]);
    expect(await status(manager, 'alerts-code')).toBe(200);
    expect(await status(manager, 'setup')).toBe(404);
    expect(await status(admin, 'alerts-code')).toBe(200);
    expect(await status(admin, 'setup')).toBe(200);

    // A lower role no longer sees the results of its former functions.
    await db.user.update({ data: { role: 'VIEWER' }, where: { id: manager.id } });
    expect(await (await call(manager)).json()).toEqual({ autoStart: true, states: [] });
  });

  it('separates users and deletes the results with the user', async () => {
    const other = await fixture.createUser('other', 'VIEWER');
    await save('COMPLETED');
    expect((await call(other, 'PUT', '/dashboard', { status: 'SKIPPED', version: 5 })).status).toBe(200);
    expect((await call(other, 'PATCH', '', { autoStart: false })).status).toBe(200);

    expect(await (await call(viewer)).json()).toEqual({
      autoStart: true,
      states: [{ key: 'dashboard', status: 'COMPLETED', version: 1 }],
    });
    expect((await call(viewer, 'DELETE')).status).toBe(204);
    expect(await (await call(viewer)).json()).toEqual({ autoStart: true, states: [] });
    expect(await (await call(other)).json()).toEqual({
      autoStart: false,
      states: [{ key: 'dashboard', status: 'SKIPPED', version: 5 }],
    });

    await db.user.delete({ where: { id: other.id } });
    expect(await db.userGuideState.count()).toBe(0);
  });

  it('keeps the preference when the results are deleted', async () => {
    expect((await call(viewer, 'PATCH', '', { autoStart: 'no' })).status).toBe(400);
    expect(await (await call(viewer, 'PATCH', '', { autoStart: false })).json()).toEqual({
      autoStart: false,
      states: [],
    });
    await call(viewer, 'DELETE');
    expect(await (await call(viewer)).json()).toEqual({ autoStart: false, states: [] });
  });

  it('refuses access tokens and missing sessions', async () => {
    const { token } = await app.get(ApiTokenService).create(viewer, {
      allRepositories: true,
      name: 'Test',
      permissions: ['work-items:read'],
      repositoryIds: [],
      runnerId: null,
    });
    for (const credential of [token, 'invalid']) {
      expect((await send(credential)).status).toBe(401);
      expect((await send(credential, 'PUT', '/dashboard', { status: 'COMPLETED', version: 1 })).status).toBe(401);
      expect((await send(credential, 'PATCH', '', { autoStart: false })).status).toBe(401);
      expect((await send(credential, 'DELETE')).status).toBe(401);
    }
  });

  it('knows only keys that fit into the database', () => {
    for (const key of Object.keys(guideAccess)) expect(key).toMatch(/^[a-z][a-z-]{1,63}$/);
    const count = (role: UserRole) => Object.keys(guideAccess).filter((key) => canUseGuide(role, key)).length;
    expect(count('VIEWER')).toBeLessThan(count('MANAGER'));
    expect(count('MANAGER')).toBeLessThan(count('SYSTEM_ADMIN'));
    expect(count('SYSTEM_ADMIN')).toBe(Object.keys(guideAccess).length);
  });
});
