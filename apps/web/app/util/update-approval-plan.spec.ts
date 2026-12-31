import { describe, expect, it } from 'vitest';

import type { PackageUpdate, PackageUpdateType } from '~/types/api/resources';

import { planUpdateApprovals, selectAllUpdates, selectionState, selectUpdate } from './update-approval-plan';

/** Build an update of the package that its identifier names. */
function createUpdate(id: string, updateType: PackageUpdateType = 'PATCH', overrides: Partial<PackageUpdate> = {}) {
  return {
    activeRequestId: null,
    activeRequestState: null,
    createdAt: '2026-12-31T00:00:00.000Z',
    currentVersion: '1.0.0',
    fixesSecurityAlert: null,
    id,
    manager: 'npm',
    manifest: 'package.json',
    newVersion: '1.0.1',
    packageName: id,
    repositoryId: 'first',
    repositoryName: 'first',
    repositoryOwner: 'owner',
    updateType,
    ...overrides,
  } satisfies PackageUpdate;
}

/** Return the identifiers of updates. */
function ids(updates: PackageUpdate[]): string[] {
  return updates.map(({ id }) => id);
}

describe('planUpdateApprovals', () => {
  it('returns nothing for an empty selection', () => {
    expect(planUpdateApprovals([])).toEqual([]);
  });

  it('bundles patch and minor updates per repository and keeps major updates alone', () => {
    const second = { repositoryId: 'second', repositoryName: 'second' };
    const plan = planUpdateApprovals([
      createUpdate('a', 'MAJOR'),
      createUpdate('b'),
      createUpdate('c', 'PATCH', second),
      createUpdate('d', 'MINOR'),
      createUpdate('e', 'MAJOR'),
    ]);
    expect(plan.map(({ major, repositoryName, updates }) => [repositoryName, major, ids(updates)])).toEqual([
      ['first', false, ['b', 'd']],
      ['first', true, ['a']],
      ['first', true, ['e']],
      ['second', false, ['c']],
    ]);
  });

  it('divides more than 200 updates', () => {
    const plan = planUpdateApprovals(Array.from({ length: 401 }, (_, index) => createUpdate(`update-${index}`)));
    expect(plan.map(({ updates }) => updates.length)).toEqual([200, 200, 1]);
  });
});

describe('selection', () => {
  const minor = createUpdate('minor', 'MINOR', { packageName: 'vite' });
  const major = createUpdate('major', 'MAJOR', { newVersion: '2.0.0', packageName: 'vite' });
  const other = createUpdate('other');

  it('keeps only one new version of a package in a file', () => {
    expect(ids(selectUpdate([minor, other], major))).toEqual(['other', 'major']);
    const otherFile = { ...major, id: 'other-file', manifest: 'web/package.json' };
    expect(ids(selectUpdate([minor], otherFile))).toEqual(['minor', 'other-file']);
  });

  it('prefers selected versions, then patch and minor ones', () => {
    expect(ids(selectAllUpdates([], [major, minor, other]))).toEqual(['minor', 'other']);
    expect(ids(selectAllUpdates([major], [major, minor, other]))).toEqual(['major', 'other']);
  });

  it('treats a list as selected when every package has a version', () => {
    expect(selectionState([], [major, minor, other])).toBe(false);
    expect(selectionState([major], [major, minor, other])).toBe('indeterminate');
    expect(selectionState([major, other], [major, minor, other])).toBe(true);
    expect(selectionState([other], [])).toBe(false);
  });
});
