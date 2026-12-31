import { describe, expect, it } from 'vitest';

import type { PackageUpdate } from '~/types/api/resources';
import { groupUpdates, selectAllUpdates, selectUpdates } from './update-approval';

/** Build an update of one package. */
function createUpdate(id: string, overrides: Partial<PackageUpdate> = {}): PackageUpdate {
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
    repositoryId: 'shop',
    repositoryName: 'shop',
    repositoryOwner: 'acme',
    updateType: 'PATCH',
    ...overrides,
  };
}

const ids = (updates: PackageUpdate[]) => updates.map(({ id }) => id).sort();

describe('selectUpdates', () => {
  it('keeps one version of each package in a file', () => {
    const patch = createUpdate('patch', { packageName: 'vite' });
    const major = createUpdate('major', { packageName: 'vite', updateType: 'MAJOR' });
    const otherFile = createUpdate('other', { manifest: 'docs/package.json', packageName: 'vite' });

    expect(ids(selectUpdates([patch, otherFile], [major]))).toEqual(['major', 'other']);
  });
});

describe('selectAllUpdates', () => {
  const patch = createUpdate('patch', { packageName: 'vite' });
  const major = createUpdate('major', { packageName: 'vite', updateType: 'MAJOR' });
  const single = createUpdate('single', { updateType: 'MAJOR' });

  it('prefers patch and minor versions, but includes packages with only a major version', () => {
    expect(ids(selectAllUpdates([], [patch, major, single]))).toEqual(['patch', 'single']);
  });

  it('keeps the version that is already selected', () => {
    expect(ids(selectAllUpdates([major], [patch, major, single]))).toEqual(['major', 'single']);
  });
});

describe('groupUpdates', () => {
  it('creates one group for each repository and one for each major update', () => {
    const tools = { repositoryId: 'tools', repositoryName: 'tools' };
    const groups = groupUpdates([
      createUpdate('tools-patch', tools),
      createUpdate('shop-major', { updateType: 'MAJOR' }),
      createUpdate('shop-patch'),
      createUpdate('shop-minor', { updateType: 'MINOR' }),
    ]);

    expect(groups.map(({ repository, updates }) => [repository, ids(updates)])).toEqual([
      ['acme/shop', ['shop-minor', 'shop-patch']],
      ['acme/shop', ['shop-major']],
      ['acme/tools', ['tools-patch']],
    ]);
  });
});
