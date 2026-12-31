import type { PackageUpdate } from '~/types/api/resources';
import { selectAllUpdates, selectionState, selectUpdate } from '~/util/update-approval-plan';

/**
 * Keep the package updates that a user selects for an approval, also when they are not shown at the moment.
 *
 * @returns The selection and its actions.
 */
export function useUpdateSelection() {
  const selected = ref<PackageUpdate[]>([]);
  const selectedIds = computed(() => new Set(selected.value.map(({ id }) => id)));

  /** Remove updates from the selection, or all of them. */
  function clear(ids?: ReadonlySet<string>): void {
    selected.value = ids ? selected.value.filter(({ id }) => !ids.has(id)) : [];
  }

  /** Select or clear one update. */
  function toggle(update: PackageUpdate): void {
    if (selectedIds.value.has(update.id)) clear(new Set([update.id]));
    else selected.value = selectUpdate(selected.value, update);
  }

  /** Select one version of every shown package, or clear all shown updates when they are already selected. */
  function toggleAll(updates: readonly PackageUpdate[]): void {
    if (stateOf(updates) === true) clear(new Set(updates.map(({ id }) => id)));
    else selected.value = selectAllUpdates(selected.value, updates);
  }

  /** Describe how much of the shown updates is selected. */
  function stateOf(updates: readonly PackageUpdate[]): boolean | 'indeterminate' {
    return selectionState(selected.value, updates);
  }

  return { clear, selected, selectedIds, stateOf, toggle, toggleAll };
}
