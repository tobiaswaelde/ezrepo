import { describe, expect, it } from 'vitest';

import { canOpenPage, hasAccess } from './access';

describe('hasAccess', () => {
  it('includes the functions of lower roles', () => {
    const levels = ['SIGNED_IN', 'MANAGER', 'SYSTEM_ADMIN'] as const;
    const allowed = (role?: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER') => levels.filter((level) => hasAccess(role, level));
    expect(allowed()).toEqual([]);
    expect(allowed('VIEWER')).toEqual(['SIGNED_IN']);
    expect(allowed('MANAGER')).toEqual(['SIGNED_IN', 'MANAGER']);
    expect(allowed('SYSTEM_ADMIN')).toEqual(levels);
  });
});

describe('canOpenPage', () => {
  it.each([
    ['/', ['VIEWER', 'MANAGER', 'SYSTEM_ADMIN']],
    ['/admin/settings', ['VIEWER', 'MANAGER', 'SYSTEM_ADMIN']],
    ['/admin/settings/mcp', ['VIEWER', 'MANAGER', 'SYSTEM_ADMIN']],
    ['/admin/settings/system', ['SYSTEM_ADMIN']],
    ['/admin/users', ['SYSTEM_ADMIN']],
    ['/alerts/alert-1', ['MANAGER', 'SYSTEM_ADMIN']],
    ['/alerts/code', ['MANAGER', 'SYSTEM_ADMIN']],
    ['/notifications', ['VIEWER', 'MANAGER', 'SYSTEM_ADMIN']],
    ['/notifications/history', ['SYSTEM_ADMIN']],
  ])('opens %s for %j', (path, roles) => {
    expect((['VIEWER', 'MANAGER', 'SYSTEM_ADMIN'] as const).filter((role) => canOpenPage(role, path))).toEqual(roles);
  });
});
