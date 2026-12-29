import type { ApiToken, ApiTokenPermission } from '~/types/api/resources';

/** State of a token that decides whether it can still be used. */
export type ApiTokenStatus = 'ACTIVE' | 'EXPIRED' | 'REVOKED';

/** Permissions that a runner can use with this version. */
export const runnerPermissions: ApiTokenPermission[] = ['runner:packages', 'runner:labels', 'runner:merge'];

/**
 * List the read permissions that a user can give to a token.
 *
 * @param role - Role of the signed-in user.
 * @returns Permissions within the rights of the role.
 */
export function readPermissions(role: string | undefined): ApiTokenPermission[] {
  const permissions: ApiTokenPermission[] = [
    'repositories:read',
    'work-items:read',
    'workflow-runs:read',
    'packages:read',
  ];
  return role === 'MANAGER' || role === 'SYSTEM_ADMIN' ? [...permissions, 'security-alerts:read'] : permissions;
}

/**
 * Derive the state of a token.
 *
 * @param token - Token metadata.
 * @param now - Current time.
 * @returns The state, where a revocation takes precedence.
 */
export function apiTokenStatus(token: Pick<ApiToken, 'expiresAt' | 'revokedAt'>, now = new Date()): ApiTokenStatus {
  if (token.revokedAt) return 'REVOKED';
  return token.expiresAt && new Date(token.expiresAt) <= now ? 'EXPIRED' : 'ACTIVE';
}
