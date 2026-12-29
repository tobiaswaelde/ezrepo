/** Permissions recognized by both token management and request authorization. */
export const apiTokenPermissions = [
  'repositories:read',
  'workflow-runs:read',
  'work-items:read',
  'security-alerts:read',
  'packages:read',
  'runner:packages',
  'runner:labels',
  'runner:merge',
  'runner:agent',
] as const;

/** One explicitly granted API permission. */
export type ApiTokenPermission = (typeof apiTokenPermissions)[number];
