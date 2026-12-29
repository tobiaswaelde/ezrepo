import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

import {
  describeDatabaseError,
  isConvertedDatabaseError,
  mapConvertedDatabaseError,
} from '../prisma/prisma-exception.filter.js';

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
    const message =
      typeof payload === 'object' && payload && 'message' in payload ? payload.message : 'Internal server error';

    const code = typeof payload === 'object' && 'code' in payload ? payload.code : undefined;

    response.status(status).json({
      ...(typeof code === 'string' ? { code } : {}),
      error: HttpStatus[status] ?? 'Error',
      message,
      statusCode: status,
    });
  }
}
