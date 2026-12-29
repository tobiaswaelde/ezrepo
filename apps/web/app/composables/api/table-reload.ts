import { useModuleApi } from '@querry-kit/nuxt/api';
import type { useGroupedTable } from '@querry-kit/nuxt/table';
import type { GroupBranch, GroupNode, GroupPath, GroupValue } from '@querry-kit/nuxt/types';
import { andWhere, filteringToWhere, sortingToOrderBy } from '@querry-kit/nuxt/utils';
import { until } from '@vueuse/core';
import type { AxiosInstance } from 'axios';
import { computed, type Ref, ref, shallowReactive } from 'vue';

/** Largest number of rows in one request while loaded rows are read again. */
const reloadBatchSize = 100;
const groupBatchSize = 25;
const maxAttempts = 3;

/** Rows without groups, or the rows of one group. */
export type LeafBranch<TItem> = GroupBranch<TItem> | GroupNode<TItem>;

/** State that a reload reads and updates. */
export interface TableReloadOptions<TItem extends Record<string, unknown>> {
  api: AxiosInstance;
  endpoint: string;
  staticFilter?: Ref<Record<string, unknown> | undefined>;
  table: ReturnType<typeof useGroupedTable<TItem>>;
}

interface RowResponse<TItem> {
  items: TItem[];
  meta: { itemCount: number; pageCount: number };
}

/**
 * Collect the branches that contain rows instead of further groups.
 *
 * @param root - Root of the table.
 * @param depth - Number of grouping levels.
 * @returns The root without grouping, or all known groups of the last level.
 */
export function leafBranches<TItem>(root: GroupBranch<TItem>, depth: number): LeafBranch<TItem>[] {
  if (depth === 0) return [root];
  return root.children.flatMap((child) => leafBranches(child, depth - 1));
}

/**
 * Read visible rows and groups again without closing groups or moving the view.
 *
 * Open groups keep their state, because their objects are reused. Closed groups only forget their rows.
 *
 * @param options - Table state and API client.
 * @returns The reload action and its latest failure.
 */
export function createTableReload<TItem extends Record<string, unknown>>(options: TableReloadOptions<TItem>) {
  const { table } = options;
  const { fields, filtering, grouping, itemsPerPage, loadingMode, root, sorting } = table;
  const api = useModuleApi(options.api, options.endpoint);
  const reloadError = ref<unknown>();
  const where = computed(() => andWhere(options.staticFilter?.value, filteringToWhere(filtering.value)));
  let running: Promise<void> | undefined;
  let requested = false;

  /** Reload once, and once more when somebody asked for it in the meantime. */
  function reload(): Promise<void> {
    requested = true;
    running ??= run().finally(() => {
      running = undefined;
    });
    return running;
  }

  async function run(): Promise<void> {
    while (requested) {
      requested = false;
      try {
        await reloadBranch(root, []);
        reloadError.value = undefined;
      } catch (error) {
        reloadError.value = error;
      }
    }
  }

  async function reloadBranch(branch: LeafBranch<TItem>, path: GroupPath): Promise<void> {
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await until(() => branch.loading).toBe(false);
      const { children, items } = branch;
      const depth = grouping.value.length;
      const isUnchanged = () =>
        branch.children === children && branch.items === items && !branch.loading && grouping.value.length === depth;
      const apply = path.length < depth ? await readGroups(branch, path) : await readRows(branch, path);
      if (!isUnchanged()) continue;
      apply();
      branch.error = undefined;
      break;
    }
    await Promise.all(
      branch.children.filter((child) => child.expanded && child.loaded).map((child) => reloadBranch(child, child.path)),
    );
  }

  async function readGroups(branch: LeafBranch<TItem>, path: GroupPath): Promise<() => void> {
    const field = grouping.value[path.length]!;
    const size = Math.max(groupBatchSize, branch.children.length);
    const descending = sorting.value.find(({ id }) => id === field)?.desc;
    const { data } = await api.groupBy<Record<string, unknown> & { _count: { _all: number } }>({
      _count: { _all: true },
      by: [field],
      orderBy: { [field]: descending ? 'desc' : 'asc' },
      skip: 0,
      take: size + 1,
      where: scopedWhere(path),
    });
    return () => {
      const known = new Map(branch.children.map((child) => [child.key, child]));
      branch.children = data.slice(0, size).map((row) => {
        const value = row[field] as GroupValue;
        const nextPath = [...path, { field, value }];
        const key = JSON.stringify(nextPath);
        return updateNode(known.get(key), { count: row._count._all, field, key, path: nextPath, value });
      });
      branch.hasMore = data.length > size;
    };
  }

  async function readRows(branch: LeafBranch<TItem>, path: GroupPath): Promise<() => void> {
    const state = table.getItemPage(path);
    if (loadingMode.value === 'pagination') {
      const wanted = state.requestedPage ?? state.page;
      let page = wanted;
      let response = await readPage(path, wanted, itemsPerPage.value);
      if (wanted > 1 && wanted > response.meta.pageCount) {
        page = Math.max(1, response.meta.pageCount);
        response = await readPage(path, page, itemsPerPage.value);
      }
      return () => {
        branch.items = response.items;
        branch.hasMore = page < response.meta.pageCount;
        Object.assign(state, { page, requestedPage: undefined, totalItems: response.meta.itemCount });
      };
    }
    const count = Math.max(branch.items.length, itemsPerPage.value);
    const pages = Array.from({ length: Math.ceil(count / reloadBatchSize) }, (_, index) => index + 1);
    const responses = await Promise.all(pages.map((page) => readPage(path, page, reloadBatchSize)));
    return () => {
      const rows = new Map(responses.flatMap(({ items }) => items).map((item) => [item.id, item]));
      branch.items = [...rows.values()].slice(0, count);
      state.totalItems = responses[0]?.meta.itemCount ?? 0;
      branch.hasMore = branch.items.length < state.totalItems;
    };
  }

  async function readPage(path: GroupPath, page: number, perPage: number): Promise<RowResponse<TItem>> {
    const order = sorting.value.some(({ id }) => id === 'id')
      ? sorting.value
      : [...sorting.value, { desc: false, id: 'id' }];
    const { data } = await api.query({
      fields: fields.value,
      orderBy: sortingToOrderBy(order),
      page,
      perPage,
      where: scopedWhere(path),
    });
    return data as RowResponse<TItem>;
  }

  function scopedWhere(path: GroupPath): string {
    const groups = path.map(({ field, value }) => ({ [field]: { equals: value } }));
    return JSON.stringify(andWhere(where.value, ...groups) ?? {});
  }

  function updateNode(
    known: GroupNode<TItem> | undefined,
    values: Pick<GroupNode<TItem>, 'count' | 'field' | 'key' | 'path' | 'value'>,
  ): GroupNode<TItem> {
    if (!known)
      return shallowReactive({
        ...values,
        children: [],
        error: undefined,
        expanded: false,
        hasMore: true,
        items: [],
        loaded: false,
        loading: false,
      });
    known.count = values.count;
    if (known.expanded || known.loading) return known;
    // A closed group loads its rows again when it opens.
    if (known.path.length === grouping.value.length) table.getItemPage(known.path).page = 1;
    Object.assign(known, { children: [], hasMore: true, items: [], loaded: false });
    return known;
  }

  return { reload, reloadError };
}
