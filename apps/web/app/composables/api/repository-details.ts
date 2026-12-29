import axios from 'axios';
import { inject, type InjectionKey, provide, readonly, ref, type Ref, watch } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { Repository, RepositoryDetail } from '~/types/api/resources';

/** Repository that the tabs of its page share. */
interface RepositoryDetails {
  /** The loaded repository. The page shows its tabs only after it is available. */
  repository: Ref<RepositoryDetail | undefined>;
  /** Apply saved settings without losing the synchronization state. */
  update: (changes: Repository) => void;
}

const repositoryDetailsKey: InjectionKey<RepositoryDetails> = Symbol('repository-details');

/**
 * Load a repository and share it with the tabs of its page.
 *
 * @param repositoryId - Repository of the current address.
 * @returns The repository, its loading state, and the actions of the page.
 */
export function provideRepositoryDetails(repositoryId: Readonly<Ref<string>>) {
  const api = useEzRepoApi();
  const repository = ref<RepositoryDetail>();
  const loading = ref(true);
  const loadError = ref(false);
  const forbidden = ref(false);

  /** Load the permission-filtered repository. A response for a previous address is ignored. */
  async function load(): Promise<void> {
    const id = repositoryId.value;
    loading.value = true;
    loadError.value = false;
    forbidden.value = false;
    repository.value = undefined;
    try {
      const { data } = await api.repositories.get(id);
      if (repositoryId.value === id) repository.value = data;
    } catch (error) {
      if (repositoryId.value !== id) return;
      forbidden.value = axios.isAxiosError(error) && [403, 404].includes(error.response?.status ?? 0);
      loadError.value = true;
    } finally {
      if (repositoryId.value === id) loading.value = false;
    }
  }

  /** Apply saved settings without losing the synchronization state. */
  function update(changes: Repository): void {
    if (repository.value) repository.value = { ...repository.value, ...changes };
  }

  provide(repositoryDetailsKey, { repository, update });
  watch(repositoryId, () => void load(), { immediate: true });

  return { forbidden: readonly(forbidden), load, loadError, loading: readonly(loading), repository, update };
}

/**
 * Use the repository of the surrounding page in one of its tabs.
 *
 * @returns The shared repository and the function that applies saved settings.
 * @throws Error when no surrounding page provides a repository.
 */
export function useRepositoryDetails(): RepositoryDetails {
  const details = inject(repositoryDetailsKey);
  if (!details) throw new Error('The repository is only available on its own page.');
  return details;
}
