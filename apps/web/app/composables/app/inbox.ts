import { computed, ref, watch } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useWorkItemSummary } from '~/composables/api/work-item-summary';
import type { WorkItem, WorkItemQuery } from '~/types/api/resources';
import { createInboxQuery, parseInboxFilters } from '~/util/inbox-filters';

const pageSize = 100;
/** The API returns at most 1,000 items per request. */
const maximumPages = 10;

/** Load the inbox for the filters in the address. */
export function useInbox() {
  const route = useRoute();
  const router = useRouter();
  const api = useEzRepoApi();
  const { refresh: refreshSummary, summary } = useWorkItemSummary();
  const items = ref<WorkItem[]>([]);
  const itemCount = ref(0);
  const pages = ref(1);
  const loading = ref(true);
  const loadError = ref(false);
  const filters = computed(() => parseInboxFilters(route.query));
  const query = computed(() => createInboxQuery(filters.value));
  const canLoadMore = computed(() => items.value.length < itemCount.value && pages.value < maximumPages);
  let latestRequest = 0;

  /** Load all displayed pages again. An older response never replaces a newer one. */
  async function load(): Promise<void> {
    const request = ++latestRequest;
    loading.value = true;
    try {
      const { data } = await api.workItems.list(filters.value, pages.value * pageSize);
      if (request !== latestRequest) return;
      items.value = data.items;
      itemCount.value = data.meta.itemCount;
      loadError.value = false;
    } catch {
      if (request === latestRequest) loadError.value = true;
    } finally {
      if (request === latestRequest) loading.value = false;
    }
  }

  async function loadMore(): Promise<void> {
    pages.value += 1;
    await load();
  }

  /** Load the list together with the counters of its views. */
  async function refresh(): Promise<void> {
    await Promise.all([load(), refreshSummary()]);
  }

  /** Change filters in the address and return to the list. */
  async function setFilters(changes: Partial<WorkItemQuery>): Promise<void> {
    await router.replace({ path: '/inbox', query: createInboxQuery({ ...filters.value, ...changes }) });
  }

  watch(
    () => JSON.stringify(query.value),
    () => {
      pages.value = 1;
      items.value = [];
      void load();
    },
    { immediate: true },
  );

  return { canLoadMore, filters, items, loadError, loading, loadMore, query, refresh, setFilters, summary };
}
