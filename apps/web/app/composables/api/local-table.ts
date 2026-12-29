import { until } from '@vueuse/core';
import type { AxiosInstance } from 'axios';
import { onMounted, type Ref, watch } from 'vue';

import type { ColumnDefinition } from '~/types/table';
import { type DataTable, type DataTableGroupField, useDataTable } from './data-table';

type LocalRow = Record<string, unknown> & { id: string };

/** Largest page of Query Kit, so that all loaded rows and groups appear at once. */
const allRows = 1_000;

/** Configuration of a table whose rows a component loads itself. */
export interface UseLocalTableOptions<TItem extends LocalRow> {
  columnDefinition: Ref<ColumnDefinition<TItem>[]>;
  /** Whether the latest attempt to load the rows failed. */
  failed?: Readonly<Ref<boolean>>;
  groupFields: Ref<readonly DataTableGroupField[]>;
  loading: Readonly<Ref<boolean>>;
  /** Key of the saved settings. */
  name: string;
  rows: Readonly<Ref<readonly TItem[]>>;
}

/** Check whether a row belongs to a group. */
function matches(row: LocalRow, where: unknown): boolean {
  return Object.entries((where ?? {}) as Record<string, unknown>).every(([field, condition]) => {
    if (field === 'AND') return (condition as unknown[]).every((entry) => matches(row, entry));
    const expected =
      condition && typeof condition === 'object' && 'equals' in condition ? condition.equals : (condition ?? null);
    return (row[field] ?? null) === expected;
  });
}

/** Compare two values in the order that people expect, with empty values at the end. */
function compare(first: unknown, second: unknown): number {
  if (first === second) return 0;
  if (first === null || first === undefined) return 1;
  if (second === null || second === undefined) return -1;
  if (typeof first === 'number' && typeof second === 'number') return first - second;
  return String(first).localeCompare(String(second), undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Answer the requests of a table from rows that are already loaded.
 *
 * @param url - Requested path with the parameters of Query Kit.
 * @param rows - All loaded rows.
 * @returns The rows, or their groups for a grouping request.
 */
export function queryLocalRows<TItem extends LocalRow>(
  url: string,
  rows: readonly TItem[],
): { items: Record<string, unknown>[]; meta?: { itemCount: number; page: number; pageCount: number } } {
  const [path = '', text = ''] = url.split('?');
  const query = new URLSearchParams(text);
  const found = rows.filter((row) => matches(row, JSON.parse(query.get('where') || '{}')));
  if (path.endsWith('/group-by')) {
    const field = query.get('by[0]') ?? '';
    const counts = new Map<unknown, number>();
    for (const row of found) counts.set(row[field] ?? null, (counts.get(row[field] ?? null) ?? 0) + 1);
    const direction = query.get(`orderBy[${field}]`) === 'desc' ? -1 : 1;
    const skip = Number(query.get('skip') ?? 0);
    const items = [...counts]
      .sort(([first], [second]) => direction * compare(first, second))
      .slice(skip, skip + Number(query.get('take') ?? allRows))
      .map(([value, count]) => ({ _count: { _all: count }, [field]: value }));
    return { items };
  }
  const orders = [...query].flatMap(([name, direction]) => {
    const field = /^orderBy\[\d+\]\[(.+)\]$/.exec(name)?.[1];
    // Rows without a selected order keep the order of the component.
    return field && field !== 'id' ? [{ direction: direction === 'desc' ? -1 : 1, field }] : [];
  });
  const items = found.toSorted((first, second) => {
    for (const { direction, field } of orders) {
      const result = direction * compare(first[field], second[field]);
      if (result) return result;
    }
    return 0;
  });
  return { items, meta: { itemCount: items.length, page: 1, pageCount: 1 } };
}

/**
 * Provide sorting and grouping for rows that a component has loaded. All rows appear at once, without pages.
 *
 * @param options - Rows with their loading state, columns, and grouping fields.
 * @returns State and actions for `CommonDataTable` and its toolbar.
 */
export function useLocalTable<TItem extends LocalRow>(options: UseLocalTableOptions<TItem>): DataTable<TItem> {
  const { failed, loading, rows } = options;
  const client = {
    get: async (url: string) => {
      await until(loading).toBe(false);
      if (failed?.value) throw new Error('The rows are not available.');
      return { data: queryLocalRows(url, rows.value) };
    },
  } as unknown as Pick<AxiosInstance, 'get'>;
  const table = useDataTable<TItem>({
    client,
    columnDefinition: options.columnDefinition,
    defaultItemsPerPage: allRows,
    endpoint: 'local',
    groupFields: options.groupFields,
    local: true,
    name: options.name,
  });

  watch([rows, loading], ([, isLoading], [, wasLoading]) => {
    // The request that started with the loading process already waits for the rows.
    if (isLoading && !wasLoading) void table.initialize();
    else if (!isLoading && !wasLoading) void table.refresh();
  });
  onMounted(() => void table.initialize());

  return table;
}
