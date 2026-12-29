import type { Filtering } from '@querry-kit/nuxt-ui/types';
import { useGroupedTable } from '@querry-kit/nuxt/table';
import type { GroupNode, GroupPath, GroupValue, TableColumn, TableLoadingMode } from '@querry-kit/nuxt/types';
import { useLocalStorage } from '@vueuse/core';
import { useRouteQuery } from '@vueuse/router';
import type { AxiosInstance } from 'axios';
import { computed, reactive, type Ref, ref, watch } from 'vue';

import type { Endpoint, Endpoints } from '~/types/api/endpoints';
import type { ColumnDefinition } from '~/types/table';
import { useApi } from './api';
import { pinActionsColumnRight, toQueryKitColumns } from './table';
import { createTableClient } from './table-client';
import { createTableReload, type LeafBranch, leafBranches } from './table-reload';

/** Largest number of grouping levels that stays readable in one table. */
export const maxGroupingLevels = 2;

/** Rows of a group that appear at first, and with every further step, while scrolling. */
const groupLoading = { groupLoadMoreItems: 20, initialGroupItems: 10, preloadGroupItems: false };

/** Field that can group the rows of a table. */
export interface DataTableGroupField {
  /** Localized name of the group of entries without a value, for example "Without author". */
  empty?: string;
  /** Localized text of a value. Fields without it show the name from the API, or the value itself. */
  format?: (value: Exclude<GroupValue, null>) => string;
  /** Do not offer the field, for example until the access of the user is known. */
  hidden?: boolean;
  label: string;
  value: string;
}

/** Configuration of a table with sorting, filters, groups, pages, and infinite scroll. */
export interface UseDataTableOptions<TItem extends Record<string, unknown>> {
  /** Source of the rows. Only tables with loaded rows replace the API client. */
  client?: Pick<AxiosInstance, 'get'>;
  columnDefinition: Ref<ColumnDefinition<TItem>[]>;
  defaultItemsPerPage?: number;
  endpoint: string;
  groupFields?: Ref<readonly DataTableGroupField[]>;
  /** Tables with loaded rows show all rows at once and keep their state out of the address. */
  local?: boolean;
  /** Key of the saved settings. */
  name: string;
  /** Additional parameters of the list and its groups, for example a text search. */
  params?: Ref<Record<string, readonly string[] | string | undefined>>;
  staticFields?: string[];
  staticFilter?: Ref<Record<string, unknown> | undefined>;
}

/** Row of a resource endpoint. */
export type DataTableRow<TEndpoint extends Endpoint> = Endpoints[TEndpoint]['dto'] & {
  id: string;
} & Record<string, unknown>;

/** Localized fallback texts of group names. */
export interface GroupNameTexts {
  empty: string;
  no: string;
  yes: string;
}

/**
 * Describe the value of a group for people.
 *
 * @param node - Field and value of the group.
 * @param field - Presentation of the grouping field.
 * @param label - Name of a related record from the API.
 * @param texts - Localized fallback texts.
 * @returns The localized name of the group.
 */
export function groupName(
  node: Pick<GroupNode<unknown>, 'value'>,
  field: DataTableGroupField | undefined,
  label: string | undefined,
  texts: GroupNameTexts,
): string {
  if (node.value === null) return field?.empty ?? texts.empty;
  if (field?.format) return field.format(node.value);
  if (typeof node.value === 'boolean') return node.value ? texts.yes : texts.no;
  return label ?? (String(node.value) || texts.empty);
}

/**
 * Provide the state of a table that shows rows directly or in groups.
 *
 * Settings are stored under the same keys as before, so earlier choices of a user stay valid.
 *
 * @param options - Endpoint, columns, grouping fields, and filters.
 * @returns State and actions for `CommonDataTable` and its toolbar.
 */
export function useDataTable<TItem extends Record<string, unknown> & { id: string }>(
  options: UseDataTableOptions<TItem>,
) {
  const { t } = useI18n();
  const local = options.local ?? false;
  const groupFields = computed(() => options.groupFields?.value ?? []);
  const columnIds = computed(() => new Set(options.columnDefinition.value.flatMap(({ id }) => id ?? [])));
  const labels = reactive(new Map<string, Record<string, string>>());
  const client = createTableClient({
    client: options.client ?? useApi(),
    // Grouping fields without a column, such as the provider behind a repository, are no fields of the resource.
    hiddenFields: () =>
      groupFields.value
        .map(({ value }) => value)
        .filter((field) => !columnIds.value.has(field) && !options.staticFields?.includes(field)),
    onLabels: (field, names) => labels.set(field, { ...labels.get(field), ...names }),
    params: () => options.params?.value ?? {},
  });
  const columns = computed(() => toQueryKitColumns(options.columnDefinition.value));
  // Filters often depend on the whole route. Only a changed filter may load the table again.
  const staticFilterText = computed(() => JSON.stringify(options.staticFilter?.value ?? null));
  const staticFilter = computed(
    () => (JSON.parse(staticFilterText.value) ?? undefined) as Record<string, unknown> | undefined,
  );
  const savedMode = useLocalStorage<TableLoadingMode>(`table:${options.name}:loading-mode`, 'pagination');
  const table = useGroupedTable<TItem, TableColumn<TItem>>({
    api: client,
    columns,
    defaultItemsPerPage: options.defaultItemsPerPage,
    endpoint: options.endpoint,
    groupableFields: groupFields.value.map(({ label, value }) => ({ label, value })),
    loading: { ...groupLoading, initialMode: savedMode.value === 'infinite' && !local ? 'infinite' : 'pagination' },
    persistenceKey: options.name,
    persistExpansion: true,
    staticFields: options.staticFields,
    staticFilter,
  });
  const { grouping, loadingMode, root } = table;
  const refreshing = ref(false);
  const { reload, reloadError } = createTableReload({
    api: client,
    endpoint: options.endpoint,
    staticFilter,
    table,
  });

  let initialized = false;

  const grouped = computed(() => grouping.value.length > 0);
  const items = computed<TItem[]>(() => leafBranches(root, grouping.value.length).flatMap((branch) => branch.items));
  // Failures to load further rows appear at the end of the table, next to the rows that stay visible.
  const loadMoreError = computed(() =>
    Boolean(
      root.error && (grouped.value ? root.children.length : loadingMode.value === 'infinite' && root.items.length),
    ),
  );
  const error = computed<unknown>(() => reloadError.value ?? (loadMoreError.value ? undefined : root.error));
  const page = computed({
    get: () => (grouped.value ? 1 : table.getItemPage().page),
    set: (value: number) => {
      if (!initialized) routePage.value = value;
      else if (!grouped.value && value !== page.value) void table.loadItemsPage([], value);
    },
  });
  const totalItems = computed(() => (grouped.value ? 0 : table.getItemPage().totalItems));
  const routePage = local ? ref(1) : useRouteQuery('page', 1, { transform: Number });

  /** Write a changed page to the address. Every write navigates, which would cancel a navigation of the user. */
  function showPageInAddress(value: number): void {
    if (value !== routePage.value) routePage.value = value;
  }

  async function initialize(): Promise<void> {
    initialized = true;
    const requestedPage = routePage.value;
    await table.initialize();
    if (requestedPage > 1 && !grouped.value) await table.loadItemsPage([], requestedPage);
    showPageInAddress(page.value);
  }

  /** Load the table again for the user and keep the current view, if there is one. */
  async function refresh(): Promise<void> {
    refreshing.value = true;
    try {
      if (root.error && !loadMoreError.value) await table.refresh();
      else await reload();
    } finally {
      refreshing.value = false;
    }
  }

  async function loadMoreItems(path: GroupPath): Promise<void> {
    const branch = findLeaf(path);
    if (!branch) return;
    const { items: previousItems } = branch;
    const previousTotal = table.getItemPage(path).totalItems;
    await table.loadMoreItems(path);
    if (branch.items === previousItems || branch.error) return;
    const rows = new Map(branch.items.map((item) => [item.id, item]));
    const isShifted = rows.size < branch.items.length;
    if (isShifted) branch.items = [...rows.values()];
    // New or deleted entries shift the batches, so rows could be missing or appear twice.
    if (isShifted || table.getItemPage(path).totalItems !== previousTotal) await reload();
  }

  function findLeaf(path: GroupPath): LeafBranch<TItem> | undefined {
    if (path.length === 0) return root;
    const key = JSON.stringify(path);
    return leafBranches(root, grouping.value.length).find((branch) => 'key' in branch && branch.key === key);
  }

  async function retry(): Promise<void> {
    if (reloadError.value) await reload();
    else if (grouped.value) await table.loadMoreGroups();
    else if (loadingMode.value === 'infinite') await loadMoreItems([]);
    else {
      const state = table.getItemPage();
      await table.loadItemsPage([], state.requestedPage ?? state.page);
    }
  }

  function updateRow(row: TItem): void {
    let moved = false;
    for (const branch of leafBranches(root, grouping.value.length)) {
      const previous = branch.items.find(({ id }) => id === row.id);
      if (!previous) continue;
      branch.items = branch.items.map((item) => (item.id === row.id ? { ...item, ...row } : item));
      moved ||= grouping.value.some((field) => !(field in row) || row[field] !== previous[field]);
    }
    if (moved) void reload();
  }

  function groupLabel(node: Pick<GroupNode<TItem>, 'field' | 'value'>): string {
    return groupName(
      node,
      groupFields.value.find(({ value }) => value === node.field),
      labels.get(node.field)?.[String(node.value)],
      { empty: t('querrykit.table.grouping.null'), no: t('common.no'), yes: t('common.yes') },
    );
  }

  watch(loadingMode, (mode) => {
    savedMode.value = mode;
  });
  watch(page, showPageInAddress);
  watch(routePage, (value) => {
    if (value !== page.value) page.value = value;
  });
  if (options.params) watch(options.params, () => void table.refresh(), { deep: true });
  watch(
    [columns, table.columnPinning],
    ([currentColumns, currentPinning]) => {
      const correctedPinning = pinActionsColumnRight(currentColumns, currentPinning);
      if (correctedPinning !== currentPinning) table.columnPinning.value = correctedPinning;
    },
    { deep: true, immediate: true },
  );

  return {
    ...table,
    columnDefinition: options.columnDefinition,
    error,
    filtering: table.filtering as Ref<Filtering>,
    groupFields,
    groupLabel,
    grouped,
    initialize,
    items,
    loadMoreError,
    loadMoreItems,
    loading: computed(() => root.loading),
    local,
    page,
    refresh,
    refreshing,
    reload,
    retry,
    totalItems,
    updateRow,
  };
}

/** State and actions of a table. */
export type DataTable<TItem extends Record<string, unknown> & { id: string }> = ReturnType<typeof useDataTable<TItem>>;
