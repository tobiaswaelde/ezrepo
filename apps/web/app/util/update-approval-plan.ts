import type { PackageUpdate } from '~/types/api/resources';

/** Largest number of updates that the API accepts in one request. */
const maximumUpdates = 200;

/** Updates that one approval sends together, so they share one pull request. */
export interface PlannedUpdateRequest {
  major: boolean;
  repositoryName: string;
  repositoryOwner: string;
  updates: PackageUpdate[];
}

/** Identify the line of a file that an update changes. Only one new version can be approved for it. */
function targetOf(update: PackageUpdate): string {
  return JSON.stringify([
    update.repositoryId,
    update.manager,
    update.manifest,
    update.packageName,
    update.currentVersion,
  ]);
}

/**
 * Divide updates into the requests that the API accepts.
 *
 * @param updates - Selected updates of any repositories.
 * @returns One request per repository for patch and minor updates, followed by one for each of its major updates.
 */
export function planUpdateApprovals(updates: readonly PackageUpdate[]): PlannedUpdateRequest[] {
  return [...new Set(updates.map(({ repositoryId }) => repositoryId))].flatMap((id) => {
    const group = updates.filter(({ repositoryId }) => repositoryId === id);
    const { repositoryName, repositoryOwner } = group[0]!;
    const bundle = group.filter(({ updateType }) => updateType !== 'MAJOR');
    const chunks = Array.from({ length: Math.ceil(bundle.length / maximumUpdates) }, (_, index) =>
      bundle.slice(index * maximumUpdates, (index + 1) * maximumUpdates),
    );
    const majors = group.filter(({ updateType }) => updateType === 'MAJOR').map((update) => [update]);
    return [
      ...chunks.map((chunk) => ({ major: false, repositoryName, repositoryOwner, updates: chunk })),
      ...majors.map((major) => ({ major: true, repositoryName, repositoryOwner, updates: major })),
    ];
  });
}

/**
 * Add one update to a selection. It replaces another new version of the same package in the same file.
 *
 * @param selected - Updates that are already selected.
 * @param update - Update to add.
 * @returns The new selection.
 */
export function selectUpdate(selected: readonly PackageUpdate[], update: PackageUpdate): PackageUpdate[] {
  const target = targetOf(update);
  return [...selected.filter((other) => targetOf(other) !== target), update];
}

/**
 * Add all updates of a list to a selection, with one version per package and file.
 *
 * @param selected - Updates that are already selected. Their versions stay.
 * @param updates - Updates to add. Patch and minor versions are preferred over major ones.
 * @returns The new selection.
 */
export function selectAllUpdates(
  selected: readonly PackageUpdate[],
  updates: readonly PackageUpdate[],
): PackageUpdate[] {
  const byTarget = new Map(selected.map((update) => [targetOf(update), update]));
  const preferred = [...updates].sort(
    (left, right) => Number(left.updateType === 'MAJOR') - Number(right.updateType === 'MAJOR'),
  );
  for (const update of preferred) if (!byTarget.has(targetOf(update))) byTarget.set(targetOf(update), update);
  return [...byTarget.values()];
}

/**
 * Describe how much of a list a selection covers.
 *
 * @param selected - Updates that are selected.
 * @param updates - Updates of the list.
 * @returns Whether one version of every package, none, or only some of them are selected.
 */
export function selectionState(
  selected: readonly PackageUpdate[],
  updates: readonly PackageUpdate[],
): boolean | 'indeterminate' {
  const selectedIds = new Set(selected.map(({ id }) => id));
  const covered = new Set(updates.filter(({ id }) => selectedIds.has(id)).map(targetOf));
  if (covered.size === 0) return false;
  return covered.size === new Set(updates.map(targetOf)).size || 'indeterminate';
}
