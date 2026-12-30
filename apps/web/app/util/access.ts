import type { AuthenticatedUser } from '~/types/api/auth';

type UserRole = AuthenticatedUser['role'];

/** Lowest role that can use a function. */
export type AccessLevel = 'MANAGER' | 'SIGNED_IN' | 'SYSTEM_ADMIN';

/** Pages that need more than a signed-in user, including the pages below them. */
export const restrictedPages: Readonly<Record<string, AccessLevel>> = {
  '/admin/providers': 'SYSTEM_ADMIN',
  '/admin/settings/authentication': 'SYSTEM_ADMIN',
  '/admin/settings/prompts': 'SYSTEM_ADMIN',
  '/admin/settings/runners': 'SYSTEM_ADMIN',
  '/admin/settings/system': 'SYSTEM_ADMIN',
  '/admin/users': 'SYSTEM_ADMIN',
  '/alerts': 'MANAGER',
  '/notifications/history': 'SYSTEM_ADMIN',
};

/**
 * Tell whether a role can use a function.
 *
 * This only controls what the application shows. The API checks the access to all data itself.
 *
 * @param role - Role of the signed-in user, or nothing without a session.
 * @param level - Lowest role for the function.
 * @returns True when the function is available.
 */
export function hasAccess(role: UserRole | undefined, level: AccessLevel): boolean {
  if (!role) return false;
  return level === 'SIGNED_IN' || role === 'SYSTEM_ADMIN' || role === level;
}

/** Return the lowest role that can open a page. Navigation, middleware, and guides share this rule. */
export function getPageAccess(path: string): AccessLevel {
  const page = Object.keys(restrictedPages).find((prefix) => path === prefix || path.startsWith(`${prefix}/`));
  return page ? restrictedPages[page]! : 'SIGNED_IN';
}

/** Tell whether a role can open a page. */
export function canOpenPage(role: UserRole | undefined, path: string): boolean {
  return hasAccess(role, getPageAccess(path));
}
