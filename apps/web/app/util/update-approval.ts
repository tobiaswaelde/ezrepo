import type { PackageUpdate } from '~/types/api/resources';

/** Updates that share one pull request. */
export interface UpdateApprovalGroup {
  key: string;
  repository: string;
  updates: PackageUpdate[];
}

/** Identify a package in one file, regardless of the offered version. */
function packageKey(update: PackageUpdate): string {
  return JSON.stringify([update.repositoryId, update.manager, update.manifest, update.packageName]);
}

/**
 * Add updates to a selection that contains one version of each package.
 *
 * Two pull requests for the same package would change the same line, so only one of them could be merged.
 *
 * @param selection - Selected updates.
 * @param added - Updates to select. Later ones replace earlier ones of the same package.
 * @returns The new selection.
 */
export function selectUpdates(selection: readonly PackageUpdate[], added: readonly PackageUpdate[]): PackageUpdate[] {
  const packages = new Map(selection.map((update) => [packageKey(update), update]));
  for (const update of added) packages.set(packageKey(update), update);
  return [...packages.values()];
}

/**
 * Select all updates. If several versions of a package are offered, patch and minor versions win over major ones.
 *
 * @param selection - Selected updates. They keep their version.
 * @param offered - Updates that the user can approve.
 * @returns The new selection.
 */
export function selectAllUpdates(
  selection: readonly PackageUpdate[],
  offered: readonly PackageUpdate[],
): PackageUpdate[] {
  const majorFirst = [...offered].sort(
    (first, second) => Number(second.updateType === 'MAJOR') - Number(first.updateType === 'MAJOR'),
  );
  return selectUpdates(selectUpdates([], majorFirst), selection);
}

/**
 * Split updates into the requests that the API accepts.
 *
 * Patch and minor updates of a repository share a pull request. Each major update gets its own.
 *
 * @param updates - Selected updates with one version of each package.
 * @returns One group for each pull request, sorted by repository.
 */
export function groupUpdates(updates: readonly PackageUpdate[]): UpdateApprovalGroup[] {
  const groups = new Map<string, UpdateApprovalGroup>();
  for (const update of updates) {
    const key = update.updateType === 'MAJOR' ? update.id : update.repositoryId;
    const group = groups.get(key) ?? {
      key,
      repository: `${update.repositoryOwner}/${update.repositoryName}`,
      updates: [],
    };
    group.updates.push(update);
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (first, second) =>
      first.repository.localeCompare(second.repository) ||
      Number(first.key === first.updates[0]?.id) - Number(second.key === second.updates[0]?.id),
  );
}
