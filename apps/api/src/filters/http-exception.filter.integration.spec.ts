import {
  type ArgumentsHost,
  BadRequestException,
  HttpException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';

import { CaslAbilityFactory } from '../casl/casl-ability.factory.js';
import { UsersQueryService } from '../modules/auth/users-query.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { HttpExceptionFilter } from './http-exception.filter.js';

describe('HttpExceptionFilter integration', () => {
  const prisma = new PrismaService();
  let logged: jest.SpyInstance;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(() => {
    logged = jest.spyOn(Logger.prototype, 'error').mockImplementation();
  });
  afterEach(() => logged.mockRestore());
  afterAll(async () => prisma.onModuleDestroy());

  /** Return the response body that a client receives for an exception. */
  function respond(exception: unknown): unknown {
    const json = jest.fn();
    const response = { status: jest.fn(() => ({ json })) };
    new HttpExceptionFilter().catch(exception, {
      switchToHttp: () => ({ getResponse: () => response }),
    } as unknown as ArgumentsHost);
    return json.mock.calls[0]?.[0] as unknown;
  }

  /** Query users and return the exception that Query Kit throws. */
  async function queryUsers(client: PrismaService, where: object): Promise<unknown> {
    const service = new UsersQueryService(client, new CaslAbilityFactory());
    const ability = service.getReadAbility({ authProvider: 'LOCAL', id: 'a', role: 'SYSTEM_ADMIN', username: 'a' });
    return service.findMany({ where }, ability).then(
      () => undefined,
      (error: unknown) => error,
    );
  }

  it('hides the name of a missing column and logs it', async () => {
    const rollback = new Error('rollback');
    let exception: unknown;
    await expect(
      prisma.$transaction(async (transaction) => {
        await transaction.$executeRawUnsafe('ALTER TABLE users DROP COLUMN "lastName"');
        exception = await queryUsers(transaction as PrismaService, { username: 'confidential-name' });
        throw rollback;
      }),
    ).rejects.toBe(rollback);

    expect(respond(exception)).toEqual({
      error: 'Database error',
      message: 'The database request could not be completed.',
      statusCode: 500,
    });
    expect(logged).toHaveBeenCalledWith(expect.stringMatching(/P2022.*lastName/));
    expect(JSON.stringify(logged.mock.calls)).not.toContain('confidential-name');
  });

  it('answers an invalid filter without internals', async () => {
    const exception = await queryUsers(prisma, { missingField: 'confidential-name' });

    expect(respond(exception)).toEqual({ error: 'BAD_REQUEST', message: 'Invalid query.', statusCode: 400 });
  });

  it('answers a value of the wrong type as an invalid request', async () => {
    const exception = await queryUsers(prisma, { id: 'not-a-uuid' });

    expect(respond(exception)).toEqual({
      error: 'Bad request',
      message: 'The query contains an invalid value.',
      statusCode: 400,
    });
  });

  it('keeps helpful validation messages', () => {
    const message = ['title should not be empty', 'property unknown should not exist'];

    expect(respond(new BadRequestException(message))).toEqual({ error: 'BAD_REQUEST', message, statusCode: 400 });
    expect(logged).not.toHaveBeenCalled();
  });

  it('uses the text of an HTTP exception or the text of its status', () => {
    expect(respond(new HttpException('Too many items.', 413))).toMatchObject({ message: 'Too many items.' });
    expect(respond(new HttpException({ code: 'EXAMPLE' }, 413))).toEqual({
      code: 'EXAMPLE',
      error: 'PAYLOAD_TOO_LARGE',
      message: 'Payload Too Large',
      statusCode: 413,
    });
    expect(respond(new HttpException('', 599))).toMatchObject({ message: 'Error', statusCode: 599 });
  });

  it('passes on codes for clients and hides unexpected errors', () => {
    expect(respond(new ServiceUnavailableException({ code: 'EXAMPLE', message: 'Later.' }))).toMatchObject({
      code: 'EXAMPLE',
      message: 'Later.',
    });
    expect(respond(new Error('column "secret" does not exist'))).toEqual({
      error: 'INTERNAL_SERVER_ERROR',
      message: 'Internal server error',
      statusCode: 500,
    });
  });
});
