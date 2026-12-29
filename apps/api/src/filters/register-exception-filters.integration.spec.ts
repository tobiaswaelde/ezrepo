import { randomUUID } from 'node:crypto';

import { Controller, Get, Logger, Post, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AppModule } from '../app.module.js';
import { PoliciesGuard } from '../casl/policies.guard.js';
import { jsonBodyLimit } from '../config/http.js';
import { ApiTokenGuard } from '../modules/api-tokens/api-token.guard.js';
import { RunnerAuthGuard } from '../modules/runners/runner-auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { registerExceptionFilters } from './register-exception-filters.js';

const storedValue = 'confidential-name';

/** Endpoints that fail with real database errors. Every transaction is rolled back by its error. */
@Controller()
class FailingController {
  constructor(private readonly prisma: PrismaService) {}

  /** Store the same username twice. */
  @Get('duplicate')
  async duplicate(): Promise<void> {
    const data = { passwordHash: 'hash', role: 'VIEWER' as const, username: storedValue };
    await this.prisma.$transaction(async ({ user }) => {
      await user.create({ data });
      await user.create({ data });
    });
  }

  /** Delete a record that does not exist. */
  @Get('missing')
  async missing(): Promise<void> {
    await this.prisma.user.delete({ where: { id: randomUUID() } });
  }

  /** Read a column that the database does not have. */
  @Get('outdated')
  async outdated(): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      await transaction.$executeRawUnsafe('ALTER TABLE users DROP COLUMN "lastName"');
      await transaction.user.findMany({ where: { username: storedValue } });
    });
  }

  /** Pass a value of the wrong type to the database client, as a server bug would do. */
  @Get('unvalidated')
  async unvalidated(): Promise<void> {
    await this.prisma.user.delete({ where: { id: storedValue } });
  }

  /** Accept a JSON body. */
  @Post('body')
  body(): void {}

  /** Fail outside the database client with a message that spans several lines. */
  @Get('unexpected')
  unexpected(): void {
    throw Object.assign(new TypeError(`Cannot use ${storedValue}\n    at ${storedValue}:1:1`), { code: 'EXAMPLE' });
  }
}

describe('registerExceptionFilters integration', () => {
  let app: NestExpressApplication;
  let logged: jest.SpyInstance;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FailingController],
      providers: [PrismaService],
    }).compile();
    app = module.createNestApplication<NestExpressApplication>({ rawBody: true });
    app.useBodyParser('json', { limit: jsonBodyLimit });
    registerExceptionFilters(app);
    await app.listen(0, '127.0.0.1');
  });
  beforeEach(() => {
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => logged.mockRestore());
  afterAll(async () => app.close());

  /** Request a path and return the complete response body. */
  async function request(path: string, init?: RequestInit): Promise<unknown> {
    const response = await fetch(`${await app.getUrl()}${path}`, init);
    const body = (await response.json()) as { statusCode: number };
    expect(response.status).toBe(body.statusCode);
    return body;
  }

  it('answers a duplicate value with a conflict', async () => {
    await expect(request('/duplicate')).resolves.toEqual({
      error: 'Conflict',
      message: 'A record with this value already exists.',
      statusCode: 409,
    });
    expect(logged).not.toHaveBeenCalled();
  });

  it('answers a missing record with not found', async () => {
    await expect(request('/missing')).resolves.toEqual({
      error: 'Not found',
      message: 'The requested resource does not exist.',
      statusCode: 404,
    });
    expect(logged).not.toHaveBeenCalled();
  });

  it('logs another database error and hides its details from the client', async () => {
    await expect(request('/outdated')).resolves.toEqual({
      error: 'Database error',
      message: 'The database request could not be completed.',
      statusCode: 500,
    });
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith(expect.stringMatching(/P2022.*lastName/));
    expect(JSON.stringify(logged.mock.calls)).not.toContain(storedValue);
  });

  it('keeps an invalid value that was not validated a server error', async () => {
    await expect(request('/unvalidated')).resolves.toMatchObject({ error: 'Database error', statusCode: 500 });
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('P2007'));
    expect(JSON.stringify(logged.mock.calls)).not.toContain(storedValue);
  });

  it('answers a body above the limit with a fitting message', async () => {
    const init = { headers: { 'content-type': 'application/json' }, method: 'POST' };
    await expect(
      request('/body', { ...init, body: JSON.stringify({ value: 'a'.repeat(1024 * 1024) }) }),
    ).resolves.toEqual({ error: 'PAYLOAD_TOO_LARGE', message: 'request entity too large', statusCode: 413 });
    expect(logged).not.toHaveBeenCalled();
  });

  it('logs the type and location of an unexpected error without its message', async () => {
    await expect(request('/unexpected')).resolves.toEqual({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
      statusCode: 500,
    });
    expect(logged).toHaveBeenCalledTimes(1);
    expect(logged).toHaveBeenCalledWith(
      expect.stringMatching(/^Request failed with TypeError \(EXAMPLE\)\.\n\s+at FailingController\.unexpected /),
    );
    expect(JSON.stringify(logged.mock.calls)).not.toContain(storedValue);
  });

  it('keeps the response for an unknown route and does not log it', async () => {
    await expect(request('/unknown')).resolves.toMatchObject({ error: 'NOT_FOUND', statusCode: 404 });
    expect(logged).not.toHaveBeenCalled();
  });
});

describe('identifiers in API routes', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    // Identifiers are validated behind the guards.
    for (const guard of [ApiTokenGuard, PoliciesGuard, RunnerAuthGuard, ThrottlerGuard])
      jest.spyOn(guard.prototype, 'canActivate').mockResolvedValue(true);
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>({ logger: false });
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    registerExceptionFilters(app);
    await app.listen(0, '127.0.0.1');
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await app.close();
  });

  it('answers a malformed identifier with a bad request in every route', async () => {
    const { router } = app.getHttpAdapter().getInstance() as {
      router: { stack: Array<{ route?: { methods: Record<string, boolean>; path: string } }> };
    };
    const routes = router.stack.flatMap(({ route }) =>
      route ? Object.keys(route.methods).map((method) => ({ method: method.toUpperCase(), path: route.path })) : [],
    );
    // Each identifier is malformed in one request, while the other identifiers of the route are valid.
    const requests = routes.flatMap(({ method, path }) =>
      (path.match(/:(?:id|\w+Id)\b/g) ?? []).map((parameter) => ({
        method,
        path: path.replace(parameter, 'not-a-uuid').replaceAll(/:\w+/g, () => randomUUID()),
      })),
    );
    expect(requests).toContainEqual({ method: 'DELETE', path: '/api/v1/users/not-a-uuid' });

    const url = await app.getUrl();
    for (const { method, path } of requests) {
      const response = await fetch(`${url}${path}`, { method });
      expect({ body: (await response.json()) as unknown, method, path, status: response.status }).toEqual({
        body: { error: 'BAD_REQUEST', message: 'Validation failed (uuid is expected)', statusCode: 400 },
        method,
        path,
        status: 400,
      });
    }
  });
});
