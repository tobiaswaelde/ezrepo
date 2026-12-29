import type { TableColumn as QueryKitTableColumn } from '@querry-kit/nuxt/types';

import type { ColumnDefinition } from '~/types/table';

/**
 * Retain local renderer metadata while adapting columns to Query Kit's field-selection contract.
 *
 * @param columnDefinition - Reactive local table column definitions.
 * @returns Visible columns with their original metadata and a resolved Query Kit identifier.
 */
export function toQueryKitColumns<TItem extends Record<string, unknown>>(
  columnDefinition: readonly ColumnDefinition<TItem>[],
): QueryKitTableColumn<TItem>[] {
  return columnDefinition.flatMap((column) => {
    if (!column.id) return [];
    return [{ ...column } as QueryKitTableColumn<TItem>];
  });
}

/**
 * Keep an actions column fixed at the far right without disturbing other user-selected pinned columns.
 *
 * @param columns - The currently visible renderer columns.
 * @param columnPinning - Persisted Query Kit pinning state.
 * @returns The original state when no actions column exists or it is already pinned right; otherwise corrected state.
 */
export function pinActionsColumnRight(
  columns: readonly { id?: string }[],
  columnPinning: Record<string, string[]>,
): Record<string, string[]> {
  if (!columns.some((column) => column.id === 'actions')) return columnPinning;

  const left = (columnPinning.left ?? []).filter((columnId) => columnId !== 'actions');
  const right = (columnPinning.right ?? []).filter((columnId) => columnId !== 'actions');
  if (left.length === (columnPinning.left ?? []).length && right.length !== (columnPinning.right ?? []).length) {
    return columnPinning;
  }

  return { ...columnPinning, left, right: [...right, 'actions'] };
}
