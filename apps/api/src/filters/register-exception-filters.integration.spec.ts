import { randomUUID } from 'node:crypto';

import { Controller, Get, type INestApplication, Logger } from '@nestjs/common';
import { Test } from '@nestjs/testing';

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

  /** Fail outside the database client with a message that spans several lines. */
  @Get('unexpected')
  unexpected(): void {
    throw Object.assign(new TypeError(`Cannot use ${storedValue}\n    at ${storedValue}:1:1`), { code: 'EXAMPLE' });
  }
}

describe('registerExceptionFilters integration', () => {
  let app: INestApplication;
  let logged: jest.SpyInstance;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [FailingController],
      providers: [PrismaService],
    }).compile();
    app = module.createNestApplication();
    registerExceptionFilters(app);
    await app.listen(0, '127.0.0.1');
  });
  beforeEach(() => {
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => logged.mockRestore());
  afterAll(async () => app.close());

  /** Request a path and return the complete response body. */
  async function request(path: string): Promise<unknown> {
    const response = await fetch(`${await app.getUrl()}${path}`);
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
