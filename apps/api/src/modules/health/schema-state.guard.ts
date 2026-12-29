import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Injectable,
  ServiceUnavailableException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';

import { schemaRecheckSeconds, SchemaStateService } from './schema-state.service.js';

/** Code that lets clients distinguish missing migrations from other failures. */
export const schemaOutdatedCode = 'DATABASE_SCHEMA_OUTDATED';

const allowOutdatedSchemaKey = 'allowOutdatedSchema';

/**
 * Keep an endpoint reachable while migrations are missing.
 *
 * @returns A decorator for a controller or one of its handlers.
 */
export const AllowOutdatedSchema = () => SetMetadata(allowOutdatedSchemaKey, true);

/** Refuses requests with one clear error while the database misses migrations of this release. */
@Injectable()
export class SchemaStateGuard implements CanActivate {
  /**
   * Initialize SchemaStateGuard with its required dependencies.
   *
   * @param reflector - Reader for the metadata of the requested endpoint.
   * @param schema - Service comparing bundled and applied migrations.
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly schema: SchemaStateService,
  ) {}

  /**
   * Allow a request unless it needs a schema that the database does not have yet.
   *
   * @param context - Nest execution context of the current request.
   * @returns True when the request may continue.
   * @throws ServiceUnavailableException - When migrations are missing. Clients can repeat the request later.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(allowOutdatedSchemaKey, targets)) return true;
    if ((await this.schema.getState()) !== 'outdated') return true;

    context.switchToHttp().getResponse<Response>().setHeader('Retry-After', String(schemaRecheckSeconds));
    throw new ServiceUnavailableException({
      code: schemaOutdatedCode,
      message: 'The database schema is outdated. An administrator must apply the pending migrations.',
      statusCode: HttpStatus.SERVICE_UNAVAILABLE,
    });
  }
}
