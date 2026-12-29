<template>
  <div class="space-y-3">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <UInput
        v-model="search"
        class="w-full sm:max-w-sm"
        icon="i-lucide-search"
        type="search"
        :disabled="loading"
        :placeholder="$t('repositories.repositorySearchPlaceholder')"
      />
      <div class="flex shrink-0 items-center gap-2">
        <p class="text-sm text-muted" aria-live="polite">
          {{ $t('repositories.selectedCount', { count: selectedRepositoryIds.length }) }}
        </p>
        <CommonDataTableToolbar :sort-fields="sortableFields" :table="table" />
      </div>
    </div>
    <div class="flex max-h-80 flex-col overflow-hidden rounded-md border border-default">
      <CommonDataTable
        flexible-column="name"
        :empty="$t('repositories.noMatchingRepositories')"
        :label="$t('repositories.addSteps.repository')"
        :table="table"
      >
        <template #leading-header>
          <UCheckbox
            :aria-label="$t('repositories.selectAllRepositories')"
            :disabled="visibleSelectableRepositories.length === 0"
            :indeterminate="someVisibleRepositoriesSelected && !allVisibleRepositoriesSelected"
            :model-value="allVisibleRepositoriesSelected"
            @update:model-value="toggleVisibleRepositories($event === true)"
          />
        </template>
        <template #leading="{ item }">
          <UCheckbox
            v-if="item"
            :aria-label="
              $t('repositories.selectRepository', {
                repository: `${item.owner}/${item.name}`,
              })
            "
            :disabled="item.tracked"
            :model-value="selectedRepositoryIds.includes(item.providerRepositoryId)"
            @click.stop
            @update:model-value="setRepositorySelected(item.providerRepositoryId, $event === true)"
          />
        </template>
        <template #tracked-cell="{ item }">
          <UBadge variant="subtle" :color="item.tracked ? 'neutral' : 'success'">
            {{ item.tracked ? $t('repositories.alreadyTracked') : $t('repositories.available') }}
          </UBadge>
        </template>
      </CommonDataTable>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { SortingField } from '@querry-kit/nuxt-ui/types';
import { computed, ref, toRef } from 'vue';

import { defineModel, defineProps } from 'vue';
import type { DataTableGroupField } from '~/composables/api/data-table';
import { useLocalTable } from '~/composables/api/local-table';
import type { ProviderRepository } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type RepositoryRow = ProviderRepository & Record<string, unknown> & { id: string };

const props = defineProps<{
  loading: boolean;
  repositories: ProviderRepository[];
}>();
const selectedRepositoryIds = defineModel<string[]>('selectedRepositoryIds', { required: true });
const { t } = useI18n();
const search = ref('');
const filteredRepositories = computed(() => {
  const normalizedSearch = search.value.trim().toLocaleLowerCase();
  if (!normalizedSearch) return props.repositories;
  return props.repositories.filter((repository) =>
    [repository.owner, repository.name, repository.url].some((value) =>
      value.toLocaleLowerCase().includes(normalizedSearch),
    ),
  );
});
const rows = computed<RepositoryRow[]>(() =>
  filteredRepositories.value.map((repository) => ({ ...repository, id: repository.providerRepositoryId })),
);
const columnDefinition = computed<ColumnDefinition<RepositoryRow>[]>(() => [
  { accessorKey: 'owner', header: t('repositories.columns.owner'), id: 'owner' },
  { accessorKey: 'name', header: t('repositories.columns.name'), id: 'name' },
  { accessorKey: 'tracked', header: t('repositories.columns.status'), id: 'tracked' },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('repositories.columns.owner'), value: 'owner' },
  { label: t('repositories.columns.name'), value: 'name' },
  { label: t('repositories.columns.status'), value: 'tracked' },
]);
const groupFields = computed<DataTableGroupField[]>(() => [{ label: t('repositories.columns.owner'), value: 'owner' }]);
const table = useLocalTable<RepositoryRow>({
  columnDefinition,
  groupFields,
  loading: toRef(() => props.loading),
  name: 'repository-selection',
  rows,
});
const visibleSelectableRepositories = computed(() =>
  filteredRepositories.value.filter((repository) => !repository.tracked),
);
const allVisibleRepositoriesSelected = computed(
  () =>
    visibleSelectableRepositories.value.length > 0 &&
    visibleSelectableRepositories.value.every((repository) =>
      selectedRepositoryIds.value.includes(repository.providerRepositoryId),
    ),
);
const someVisibleRepositoriesSelected = computed(() =>
  visibleSelectableRepositories.value.some((repository) =>
    selectedRepositoryIds.value.includes(repository.providerRepositoryId),
  ),
);

/** Select or deselect one available provider repository. */
function setRepositorySelected(providerRepositoryId: string, selected: boolean): void {
  const repository = props.repositories.find((item) => item.providerRepositoryId === providerRepositoryId);
  if (!repository || repository.tracked) return;

  selectedRepositoryIds.value = selected
    ? [...new Set([...selectedRepositoryIds.value, providerRepositoryId])]
    : selectedRepositoryIds.value.filter((id) => id !== providerRepositoryId);
}

/** Select or deselect every available repository visible through the current search. */
function toggleVisibleRepositories(selected: boolean): void {
  const visibleIds = new Set(visibleSelectableRepositories.value.map((repository) => repository.providerRepositoryId));
  selectedRepositoryIds.value = selected
    ? [...new Set([...selectedRepositoryIds.value, ...visibleIds])]
    : selectedRepositoryIds.value.filter((id) => !visibleIds.has(id));
}
</script>
