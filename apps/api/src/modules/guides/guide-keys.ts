/** Lowest role that can open the page of a guide. */
export type GuideAccess = 'MANAGER' | 'SIGNED_IN' | 'SYSTEM_ADMIN';

/**
 * Guides whose state can be stored, with the access to their page.
 *
 * The web application defines the guides themselves. Its tests compare every definition with this list.
 */
export const guideAccess: Readonly<Record<string, GuideAccess>> = {
  'alerts-code': 'MANAGER',
  'alerts-dependencies': 'MANAGER',
  'alerts-secrets': 'MANAGER',
  'awaiting-approval': 'SIGNED_IN',
  dashboard: 'SIGNED_IN',
  inbox: 'SIGNED_IN',
  issues: 'SIGNED_IN',
  jobs: 'SIGNED_IN',
  'needs-attention': 'SIGNED_IN',
  'notification-history': 'SYSTEM_ADMIN',
  notifications: 'SIGNED_IN',
  'package-updates': 'SIGNED_IN',
  providers: 'SYSTEM_ADMIN',
  'pull-requests': 'SIGNED_IN',
  repositories: 'SIGNED_IN',
  'repository-details': 'SIGNED_IN',
  settings: 'SIGNED_IN',
  'settings-api-tokens': 'SIGNED_IN',
  'settings-authentication': 'SYSTEM_ADMIN',
  'settings-mcp': 'SIGNED_IN',
  'settings-runners': 'SYSTEM_ADMIN',
  'settings-system': 'SYSTEM_ADMIN',
  setup: 'SYSTEM_ADMIN',
  'update-request': 'SIGNED_IN',
  users: 'SYSTEM_ADMIN',
  'workflow-runs': 'SIGNED_IN',
};

/**
 * Tell whether a role can open the page of a guide.
 *
 * @param role - Role of the signed-in user.
 * @param key - Key of the guide, which can be unknown.
 * @returns True for a known guide of the role.
 */
export function canUseGuide(role: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER', key: string): boolean {
  if (!Object.hasOwn(guideAccess, key)) return false;
  const access = guideAccess[key];
  return access === 'SIGNED_IN' || role === 'SYSTEM_ADMIN' || access === role;
}
