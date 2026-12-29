import { STATUS_CODES } from 'node:http';

import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

import {
  describeDatabaseError,
  isConvertedDatabaseError,
  mapConvertedDatabaseError,
} from '../prisma/prisma-exception.filter.js';

/**
 * Describe an unexpected error for the log. The message is left out, because it can contain stored data or secrets.
 *
 * @param exception - Value that was thrown.
 * @returns The type, the error code when it is known, and the code locations of the error.
 */
export function describeUnexpectedError(exception: unknown): string {
  if (!(exception instanceof Error)) return `Request failed with a thrown value of type ${typeof exception}.`;
  const { message, name, stack = '' } = exception;
  const code = 'code' in exception ? exception.code : undefined;
  const description = typeof code === 'string' && /^\w+$/.test(code) ? `${name} (${code})` : name;
  // The stack starts with the message, which can span several lines.
  const frames = stack
    .slice(stack.indexOf(message) + message.length)
    .split('\n')
    .filter((line) => /^\s+at .*(:\d+:\d+|<anonymous>|native)\)?$/.test(line));
  return [`Request failed with ${description}.`, ...frames].join('\n');
}

/**
 * Return the message of an HTTP exception for the client. Unexpected errors keep a general message, because their own
 * message can contain internals.
 *
 * @param exception - Value that was thrown.
 * @returns The message or validation messages of the exception, or the standard text of its status when it has none.
 */
function getPublicMessage(exception: unknown): unknown {
  if (!(exception instanceof HttpException)) return 'Internal server error';
  const payload = exception.getResponse();
  const message = typeof payload === 'object' && 'message' in payload ? payload.message : payload;
  const hasMessage = Array.isArray(message) || (typeof message === 'string' && message !== '');
  return hasMessage ? message : (STATUS_CODES[exception.getStatus()] ?? 'Error');
}

/** Produces a stable response shape for unhandled HTTP and application errors. */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  /**
   * Translate an exception into the stable HTTP error response.
   *
   * @param exception - Exception to translate into the public error contract.
   * @param host - Nest arguments host providing the HTTP response.
   * @returns No return value.
   */
  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = exception instanceof HttpException ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;
    const payload = exception instanceof HttpException ? exception.getResponse() : undefined;
    if (isConvertedDatabaseError(payload)) {
      const mapped = mapConvertedDatabaseError(payload);
      this.logger.error(describeDatabaseError(payload.code, payload.data));
      response.status(mapped.status).json({ error: mapped.error, message: mapped.message, statusCode: mapped.status });
      return;
    }
    if (!(exception instanceof HttpException)) this.logger.error(describeUnexpectedError(exception));
    const code = typeof payload === 'object' && 'code' in payload ? payload.code : undefined;

    response.status(status).json({
      ...(typeof code === 'string' ? { code } : {}),
      error: HttpStatus[status] ?? 'Error',
      message: getPublicMessage(exception),
      statusCode: status,
    });
  }
}
