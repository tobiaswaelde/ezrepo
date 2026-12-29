import type { AxiosInstance } from 'axios';
import { computed, onBeforeUnmount, type Ref, ref, shallowRef, watch } from 'vue';

import { useApi } from '~/composables/api/api';
import type { PaginatedDto } from '~/composables/api/module-api';
import {
  globalSearchMinimumLength,
  type GlobalSearchQuery,
  parseGlobalSearchQuery,
  preferExactNumber,
} from '~/composables/app/global-search-query';
import { rankSearchResults } from '~/composables/app/global-search-ranking';
import { useAuthStore } from '~/store/auth';
import { apiEndpoints } from '~/types/api/endpoints';
import type { Issue, ProviderAccount, PullRequest, Repository, WorkflowRun } from '~/types/api/resources';

const debounceMilliseconds = 250;
const requestedResults = 20;
const shownResults = 5;

type Search<T> = (query: GlobalSearchQuery, signal: AbortSignal) => Promise<T[]>;

interface SearchGroupOptions<T> {
  /** Whether the current user can search for these results with this input. */
  enabled: (query: GlobalSearchQuery) => boolean;
  search: Search<T>;
}

/** Create the state of one kind of results, which loads and fails independently of the others. */
function createSearchGroup<T>(options: SearchGroupOptions<T>) {
  const error = ref(false);
  const items = shallowRef<T[]>([]);
  const loading = ref(false);
  let controller: AbortController | undefined;
  let latest: GlobalSearchQuery | undefined;

  /** Abort the running request and forget the results. */
  function reset(): void {
    controller?.abort();
    controller = undefined;
    error.value = false;
    items.value = [];
    loading.value = false;
  }

  /** Load the results of an input. The answer of an outdated request is ignored. */
  async function load(query: GlobalSearchQuery): Promise<void> {
    reset();
    if (!options.enabled(query)) return;
    latest = query;
    const current = new AbortController();
    controller = current;
    loading.value = true;
    try {
      const results = await options.search(query, current.signal);
      if (controller === current) items.value = results.slice(0, shownResults);
    } catch {
      if (controller === current) error.value = true;
    } finally {
      if (controller === current) loading.value = false;
    }
  }

  /** Repeat the latest request after a failure. */
  async function retry(): Promise<void> {
    if (latest) await load(latest);
  }

  return { error, items, load, loading, reset, retry };
}

/** Request the best matches of one resource list. */
async function requestList<T>(
  api: AxiosInstance,
  path: string,
  params: Record<string, string>,
  signal: AbortSignal,
): Promise<T[]> {
  const response = await api.get<PaginatedDto<T>>(path, {
    params: { page: 1, perPage: requestedResults, ...params },
    signal,
  });
  return response.data.items;
}

/**
 * Search the resources that the current user can read.
 *
 * @param input - Text that the user entered.
 * @returns One independent group for each kind of result.
 */
export function useGlobalSearch(input: Readonly<Ref<string>>) {
  const api = useApi();
  const auth = useAuthStore();
  let debounceTimer: ReturnType<typeof setTimeout> | undefined;

  const query = computed(() => parseGlobalSearchQuery(input.value));
  const canSearch = computed(() => query.value.isNumber || query.value.term.length >= globalSearchMinimumLength);
  const isLongEnough = ({ term }: GlobalSearchQuery) => term.length >= globalSearchMinimumLength;

  /** Search issues or pull requests by title, or by number with exact matches first. */
  function searchWorkItems<T extends Issue | PullRequest>(path: string): Search<T> {
    return async ({ isNumber, term }, signal) => {
      const fields = 'id,number,title,state,repositoryId,repositoryName,repositoryOwner';
      const matches = requestList<T>(api, path, { fields, search: term }, signal);
      if (!isNumber) {
        return rankSearchResults(await matches, term, (item) => ({ id: item.id, label: item.title }), shownResults);
      }
      // The newest matches do not always contain the exact number, for example for a single digit.
      const where = JSON.stringify({ number: { equals: term } });
      const exact = requestList<T>(api, path, { fields, where }, signal);
      return preferExactNumber((await Promise.all([exact, matches])).flat(), term);
    };
  }

  const repositories = createSearchGroup<Repository>({
    enabled: isLongEnough,
    search: async ({ term }, signal) =>
      rankSearchResults(
        await requestList<Repository>(
          api,
          apiEndpoints.repositories,
          { fields: 'id,owner,name,url', search: term },
          signal,
        ),
        term,
        ({ id, name, owner, url }) => ({ id, label: `${owner}/${name}`, supportingText: url }),
        shownResults,
      ),
  });
  const issues = createSearchGroup<Issue>({
    enabled: () => true,
    search: searchWorkItems<Issue>(`/${apiEndpoints.issues}`),
  });
  const pullRequests = createSearchGroup<PullRequest>({
    enabled: () => true,
    search: searchWorkItems<PullRequest>(`/${apiEndpoints.pullRequests}`),
  });
  const workflowRuns = createSearchGroup<WorkflowRun>({
    enabled: isLongEnough,
    search: async ({ term }, signal) =>
      rankSearchResults(
        await requestList<WorkflowRun>(
          api,
          `/${apiEndpoints.workflowRuns}`,
          { fields: 'id,workflowName,displayTitle,url,status,repositoryName,repositoryOwner', search: term },
          signal,
        ),
        term,
        ({ displayTitle, id, repositoryName, repositoryOwner, workflowName }) => ({
          id,
          label: workflowName,
          supportingText: `${displayTitle} ${repositoryOwner}/${repositoryName}`,
        }),
        shownResults,
      ),
  });
  const providerAccounts = createSearchGroup<ProviderAccount>({
    enabled: (current) => auth.user?.role === 'SYSTEM_ADMIN' && isLongEnough(current),
    search: async ({ term }, signal) =>
      rankSearchResults(
        await requestList<ProviderAccount>(
          api,
          apiEndpoints.providerAccounts.base,
          { fields: 'id,displayName,providerType,baseUrl', search: term },
          signal,
        ),
        term,
        ({ baseUrl, displayName, id, providerType }) => ({
          id,
          label: displayName,
          supportingText: `${providerType} ${baseUrl ?? ''}`,
        }),
        shownResults,
      ),
  });
  const groups = [repositories, issues, pullRequests, workflowRuns, providerAccounts];
  const waiting = ref(false);
  const isSearching = computed(() => waiting.value || groups.some(({ loading }) => loading.value));

  /** Abort all requests and forget the results of the previous input. */
  function cancel(): void {
    clearTimeout(debounceTimer);
    waiting.value = false;
    for (const group of groups) group.reset();
  }

  watch([() => query.value.term, () => query.value.isNumber, () => auth.user?.role], () => {
    cancel();
    if (!canSearch.value) return;
    waiting.value = true;
    debounceTimer = setTimeout(() => {
      waiting.value = false;
      for (const group of groups) void group.load(query.value);
    }, debounceMilliseconds);
  });

  onBeforeUnmount(cancel);

  return { canSearch, isSearching, issues, providerAccounts, pullRequests, query, repositories, workflowRuns };
}
