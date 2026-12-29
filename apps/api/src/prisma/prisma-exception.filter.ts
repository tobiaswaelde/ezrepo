import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

import { Prisma } from '../generated/prisma/client.js';

export interface MappedDatabaseException {
  error: string;
  message: string;
  status: HttpStatus;
}

/**
 * Convert a known Prisma request error to the stable public API error contract.
 *
 * Invalid values stay internal server errors. Controllers and DTOs validate the values of clients, so an invalid value
 * that reaches the database client is a bug of the server and must be logged.
 *
 * @param exception - The Prisma error raised by the database client.
 * @returns The safe HTTP response properties for the exception.
 */
export function mapPrismaException(exception: Prisma.PrismaClientKnownRequestError): MappedDatabaseException {
  switch (exception.code) {
    case 'P2002':
      return {
        error: 'Conflict',
        message: 'A record with this value already exists.',
        status: HttpStatus.CONFLICT,
      };
    case 'P2003':
      return {
        error: 'Conflict',
        message: 'This record is still referenced by another resource.',
        status: HttpStatus.CONFLICT,
      };
    case 'P2025':
      return {
        error: 'Not found',
        message: 'The requested resource does not exist.',
        status: HttpStatus.NOT_FOUND,
      };
    default:
      return {
        error: 'Database error',
        message: 'The database request could not be completed.',
        status: HttpStatus.INTERNAL_SERVER_ERROR,
      };
  }
}

/** Prisma codes for values that do not fit the type of their field. */
const invalidValueCodes = new Set(['P2007', 'P2020', 'P2023']);

/** Database error that Query Kit converted into the payload of a bad request. */
export interface ConvertedDatabaseError {
  code: string;
  data?: unknown;
}

/**
 * Detect a payload in which Query Kit copied the message and metadata of a database error.
 *
 * @param payload - Response payload of an HTTP exception.
 * @returns Whether the payload can contain names of tables or columns.
 */
export function isConvertedDatabaseError(payload: unknown): payload is ConvertedDatabaseError {
  return (
    typeof payload === 'object' &&
    payload !== null &&
    'data' in payload &&
    'code' in payload &&
    typeof payload.code === 'string'
  );
}

/**
 * Map a converted database error to a response without database details.
 *
 * @param error - Payload created by Query Kit.
 * @returns The safe HTTP response properties for the error.
 */
export function mapConvertedDatabaseError(error: ConvertedDatabaseError): MappedDatabaseException {
  if (invalidValueCodes.has(error.code)) {
    return { error: 'Bad request', message: 'The query contains an invalid value.', status: HttpStatus.BAD_REQUEST };
  }
  return mapPrismaException({ code: error.code } as Prisma.PrismaClientKnownRequestError);
}

/**
 * Describe a database error for the log. Messages and values are left out, because they can contain stored data.
 *
 * @param code - Error code of the database client.
 * @param meta - Metadata of the database client.
 * @returns The code with the affected model, table, and column when they are known.
 */
export function describeDatabaseError(code: string, meta: unknown): string {
  const details = meta as
    | {
        column?: unknown;
        driverAdapterError?: { cause?: Record<string, unknown> };
        modelName?: unknown;
        table?: unknown;
      }
    | undefined;
  const cause = details?.driverAdapterError?.cause;
  const names = {
    column: details?.column ?? cause?.column,
    kind: cause?.kind,
    model: details?.modelName,
    table: details?.table ?? cause?.table,
  };
  const description = Object.entries(names)
    .filter(([, value]) => typeof value === 'string')
    .map(([name, value]) => `${name}: ${String(value)}`)
    .join(', ');
  return `Database request failed with ${code}${description ? ` (${description})` : ''}.`;
}

/** Converts known Prisma request errors into safe HTTP responses. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  /**
   * Translate an exception into the stable HTTP error response.
   *
   * @param exception - Exception to translate into the public error contract.
   * @param host - Nest arguments host providing the HTTP response.
   * @returns No return value.
   */
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const mapped = mapPrismaException(exception);
    if (mapped.status === HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(describeDatabaseError(exception.code, exception.meta));
    }

    response.status(mapped.status).json({
      error: mapped.error,
      message: mapped.message,
      statusCode: mapped.status,
    });
  }
}
