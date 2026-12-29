import { describe, expect, it } from 'vitest';

import type { GuideDefinition } from '~/guides/types';

import { getAccessibleGuides, getGuidePath, getGuideStatus, matchesGuide, needsEntry } from './guides';

/** Create a guide for a page. */
function createGuide(route: string, steps: GuideDefinition['steps'] = [{ text: 'first' }]): GuideDefinition {
  return { description: 'test', key: 'test', route, steps, title: 'test', version: 2 };
}

describe('matchesGuide', () => {
  it.each([
    ['/', '/', true],
    ['/', '/inbox', false],
    ['/inbox/:id?', '/inbox', true],
    ['/inbox/:id?', '/inbox/item-1', true],
    ['/inbox/:id?', '/inboxes', false],
    ['/repositories', '/repositories/1', false],
    ['/repositories/:id', '/repositories', false],
    ['/repositories/:id', '/repositories/1', true],
    ['/workflow-runs', '/workflow-runs/needs-attention', false],
  ])('compares %s with %s', (route, path, expected) => {
    expect(matchesGuide({ route }, path)).toBe(expected);
  });
});

describe('getGuidePath', () => {
  it('fills in the entry and leaves out optional parameters', () => {
    expect(getGuidePath({ route: '/' })).toBe('/');
    expect(getGuidePath({ route: '/inbox/:id?' })).toBe('/inbox');
    expect(getGuidePath({ route: '/updates/:id' }, 'request-1')).toBe('/updates/request-1');
    expect(['/', '/inbox/:id?', '/updates/:id'].map((route) => needsEntry({ route }))).toEqual([false, false, true]);
  });
});

describe('getAccessibleGuides', () => {
  const guides = [
    createGuide('/', [{ text: 'all' }, { access: 'SYSTEM_ADMIN', text: 'administrator' }]),
    createGuide('/alerts/code'),
    createGuide('/admin/users'),
  ];

  it('leaves out guides and steps without access', () => {
    const list = (role?: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER') =>
      getAccessibleGuides(guides, role).map(({ route, steps }) => `${route} ${steps.length}`);
    expect(list()).toEqual([]);
    expect(list('VIEWER')).toEqual(['/ 1']);
    expect(list('MANAGER')).toEqual(['/ 1', '/alerts/code 1']);
    expect(list('SYSTEM_ADMIN')).toEqual(['/ 2', '/alerts/code 1', '/admin/users 1']);
  });
});

describe('getGuideStatus', () => {
  it.each([
    [undefined, 'new'],
    [{ status: 'COMPLETED', version: 2 }, 'finished'],
    [{ status: 'SKIPPED', version: 2 }, 'skipped'],
    [{ status: 'COMPLETED', version: 1 }, 'updated'],
  ] as const)('describes %j as %s', (state, expected) => {
    expect(getGuideStatus(createGuide('/'), state && { key: 'test', ...state })).toBe(expected);
  });
});
