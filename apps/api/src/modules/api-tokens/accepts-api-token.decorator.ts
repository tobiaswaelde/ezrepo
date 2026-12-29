import { applyDecorators, SetMetadata } from '@nestjs/common';
import { ApiExtension } from '@nestjs/swagger';

import type { ApiTokenPermission } from './api-token-permissions.js';

/** Metadata key of the permissions that open a route for API tokens. */
export const API_TOKEN_PERMISSIONS_KEY = 'ezrepo:api-token-permissions';

/**
 * Open a route for API tokens that hold at least one of the permissions. All other routes refuse API tokens.
 *
 * Never use it for decisions, administration, or credentials.
 *
 * @param permissions - Permissions of which one is sufficient.
 * @returns A decorator storing and documenting the permissions.
 */
export const AcceptsApiToken = (...permissions: [ApiTokenPermission, ...ApiTokenPermission[]]) =>
  applyDecorators(
    SetMetadata(API_TOKEN_PERMISSIONS_KEY, permissions),
    ApiExtension('x-api-token-permissions', permissions),
  );
