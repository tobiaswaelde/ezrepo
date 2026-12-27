import { type CanActivate, type ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';

import type { Runner } from '../../generated/prisma/client.js';
import { RunnersService } from './runners.service.js';

/** Request that passed runner authentication. */
export interface RunnerRequest {
  headers: { authorization?: string };
  runner: Runner;
}

/** Accepts only active runner tokens; user and MCP tokens are rejected. */
@Injectable()
export class RunnerAuthGuard implements CanActivate {
  /**
   * Initialize RunnerAuthGuard with its required dependencies.
   *
   * @param runners - Service authenticating runner tokens.
   */
  constructor(private readonly runners: RunnersService) {}

  /**
   * Authenticate the bearer token and attach its runner to the request.
   *
   * @param context - Nest execution context containing the HTTP request.
   * @returns True when the runner token is active.
   * @throws UnauthorizedException - The token is missing, unknown, or revoked.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RunnerRequest>();
    const token = /^Bearer ([^\s]+)$/.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException();
    request.runner = await this.runners.authenticate(token);
    return true;
  }
}
