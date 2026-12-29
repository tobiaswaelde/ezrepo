import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { API_TOKEN_PERMISSIONS_KEY } from '../api-tokens/accepts-api-token.decorator.js';
import type { ApiTokenPermission } from '../api-tokens/api-token-permissions.js';
import { apiTokenPrefix, ApiTokenService } from '../api-tokens/api-token.service.js';
import type { RunnerAccess } from './runner-access.js';
import { RunnersService } from './runners.service.js';

/** Request that passed runner authentication. */
export interface RunnerRequest {
  headers: { authorization?: string };
  runner: RunnerAccess;
}

/** Accepts API tokens of a runner and, for package updates only, runner tokens. Sessions and MCP tokens are refused. */
@Injectable()
export class RunnerAuthGuard implements CanActivate {
  /**
   * Initialize RunnerAuthGuard with its required dependencies.
   *
   * @param reflector - Nest metadata reader for the permissions of a route.
   * @param runners - Service authenticating runner tokens.
   * @param tokens - Service resolving the current access of an API token.
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly runners: RunnersService,
    private readonly tokens: ApiTokenService,
  ) {}

  /**
   * Authenticate the bearer token and attach its runner to the request.
   *
   * @param context - Nest execution context containing the current handler and HTTP request.
   * @returns True when the token belongs to an active runner and has a permission of the route.
   * @throws UnauthorizedException - The token is missing, unknown, expired, or revoked.
   * @throws ForbiddenException - The token lacks the permission of the route.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<RunnerRequest>();
    const token = /^Bearer ([^\s]+)$/.exec(request.headers.authorization ?? '')?.[1];
    if (!token) throw new UnauthorizedException();
    const accepted = this.reflector.get<ApiTokenPermission[] | undefined>(
      API_TOKEN_PERMISSIONS_KEY,
      context.getHandler(),
    );

    if (!token.startsWith(apiTokenPrefix)) {
      const runner = await this.runners.authenticate(token);
      if (!accepted?.includes('runner:packages')) throw new ForbiddenException();
      request.runner = runner;
      return true;
    }
    const { permissions, repositoryIds, runnerId } = await this.tokens.authenticate(token);
    if (!runnerId || !accepted?.some((permission) => permissions.includes(permission))) throw new ForbiddenException();
    await this.runners.recordContact(runnerId);
    request.runner = { id: runnerId, permissions, repositoryIds };
    return true;
  }
}
