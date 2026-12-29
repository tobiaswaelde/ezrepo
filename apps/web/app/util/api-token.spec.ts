import { describe, expect, it } from 'vitest';

import { apiTokenStatus, readPermissions, runnerPermissions } from './api-token';

describe('API tokens', () => {
  it('derives the state from revocation and expiry', () => {
    const now = new Date('2026-12-29T12:00:00.000Z');
    expect(apiTokenStatus({ expiresAt: null, revokedAt: null }, now)).toBe('ACTIVE');
    expect(apiTokenStatus({ expiresAt: '2026-12-29T12:00:01.000Z', revokedAt: null }, now)).toBe('ACTIVE');
    expect(apiTokenStatus({ expiresAt: '2026-12-29T12:00:00.000Z', revokedAt: null }, now)).toBe('EXPIRED');
    expect(apiTokenStatus({ expiresAt: '2026-12-29T11:00:00.000Z', revokedAt: now.toISOString() }, now)).toBe(
      'REVOKED',
    );
  });

  it('offers security alerts only to users who can read them', () => {
    expect(readPermissions('VIEWER')).not.toContain('security-alerts:read');
    expect(readPermissions('MANAGER')).toContain('security-alerts:read');
    expect(readPermissions('SYSTEM_ADMIN')).toContain('security-alerts:read');
  });

  it('offers the runner permissions of the available workflows, but not the agent permission', () => {
    expect(runnerPermissions).toEqual(['runner:packages', 'runner:labels', 'runner:merge']);
  });
});
