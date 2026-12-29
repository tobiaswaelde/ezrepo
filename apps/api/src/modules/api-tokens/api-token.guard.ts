import { BadRequestException, type ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuthGuard } from '@nestjs/passport';

import type { AuthenticatedUser } from '../auth/types.js';
import { API_TOKEN_PERMISSIONS_KEY } from './accepts-api-token.decorator.js';
import type { ApiTokenPermission } from './api-token-permissions.js';
import { apiTokenPrefix, ApiTokenService } from './api-token.service.js';

/** Query options that are not part of the contract for API tokens. */
const unsupportedOptions = /^(?:where|orderBy)(?:$|[.[])/;

interface AuthenticatedRequest {
  headers: { authorization?: string };
  query: Record<string, unknown>;
  user?: AuthenticatedUser;
}

/** Accepts sessions on every protected route and API tokens only on routes that declare a permission. */
@Injectable()
export class ApiTokenGuard extends AuthGuard('jwt') {
  /**
   * Initialize ApiTokenGuard with its required dependencies.
   *
   * @param reflector - Nest metadata reader for the permissions of a route.
   * @param tokens - Service resolving the current access of an API token.
   */
  constructor(
    private readonly reflector: Reflector,
    private readonly tokens: ApiTokenService,
  ) {
    super();
  }

  /**
   * Authenticate a session or an API token and attach the resulting identity to the request.
   *
   * @param context - Nest execution context containing the current handler and HTTP request.
   * @returns True when the caller may continue to the policies of the route.
   * @throws UnauthorizedException - The credential is invalid, or the route does not accept API tokens.
   * @throws ForbiddenException - The API token lacks the permission of the route.
   * @throws BadRequestException - An API token was used with custom conditions or sort orders.
   */
  override async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = /^Bearer ([^\s]+)$/i.exec(request.headers.authorization ?? '')?.[1];
    const accepted = this.reflector.get<ApiTokenPermission[] | undefined>(
      API_TOKEN_PERMISSIONS_KEY,
      context.getHandler(),
    );
    // Without a declared permission, the session check below refuses the API token like any other unknown credential.
    if (!accepted || !token?.startsWith(apiTokenPrefix)) return (await super.canActivate(context)) as boolean;

    const access = await this.tokens.authenticate(token);
    if (!accepted.some((permission) => access.permissions.includes(permission))) throw new ForbiddenException();
    if (Object.keys(request.query).some((option) => unsupportedOptions.test(option)))
      throw new BadRequestException('API tokens do not support custom conditions and sort orders.');
    // The lowest role keeps every check that does not use the ability from granting more than the token.
    request.user = { ...access.owner, apiToken: access, role: 'VIEWER' };
    return true;
  }
}
