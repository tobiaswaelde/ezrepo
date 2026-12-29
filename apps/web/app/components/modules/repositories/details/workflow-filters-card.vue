<template>
  <UCard :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="font-semibold">{{ $t('repositoryDetails.workflowFilters') }}</h2>
          <p class="text-sm text-muted">{{ $t('repositoryDetails.workflowFiltersDescription') }}</p>
        </div>
        <div class="flex shrink-0">
          <CommonDataTableToolbar :sort-fields="sortableFields" :table="table" />
          <CommonDocsLink area="workflowFilters" />
        </div>
      </div>
    </template>

    <UAlert
      v-if="error"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('repositoryDetails.saveError')"
    />
    <div class="flex flex-col gap-2 sm:flex-row">
      <USelect v-model="form.mode" class="sm:w-36" :items="filterModeOptions" />
      <UInput v-model="form.pattern" class="flex-1" :placeholder="$t('repositoryDetails.filterPlaceholder')" />
      <UButton
        icon="i-lucide-plus"
        :aria-label="$t('repositoryDetails.addFilter')"
        :disabled="!form.pattern.trim()"
        :loading="adding"
        @click="addWorkflowFilter"
      />
    </div>

    <CommonDataTable
      flexible-column="pattern"
      :empty="$t('repositoryDetails.noWorkflowFilters')"
      :label="$t('repositoryDetails.workflowFilters')"
      :table="table"
    >
      <template #mode-cell="{ item }">
        <UBadge variant="subtle" :color="item.mode === 'DENY' ? 'error' : 'success'">
          {{ item.mode === 'DENY' ? $t('repositoryDetails.deny') : $t('repositoryDetails.allow') }}
        </UBadge>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end">
          <UTooltip :portal="false" :text="$t('repositoryDetails.delete')">
            <span class="inline-flex">
              <UButton
                color="error"
                icon="i-lucide-trash-2"
                variant="ghost"
                :aria-label="$t('repositoryDetails.delete')"
                :disabled="isPending(item.id)"
                :loading="isPending(item.id)"
                @click="removeWorkflowFilter(item.id)"
              />
            </span>
          </UTooltip>
        </div>
      </template>
    </CommonDataTable>
  </UCard>
</template>

<script setup lang="ts">
import type { SortingField } from '@querry-kit/nuxt-ui/types';
import { computed, onMounted, reactive, ref } from 'vue';

import { defineProps } from 'vue';
import type { DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useLocalTable } from '~/composables/api/local-table';
import { usePageErrors } from '~/composables/app/page-errors';
import { usePendingActions } from '~/composables/use-pending-actions';
import type { WorkflowFilter } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type FilterRow = WorkflowFilter & Record<string, unknown>;

const props = defineProps<{
  repositoryId: string;
}>();

const { t } = useI18n();
const api = useEzRepoApi();
const { isPending, run: runPendingAction } = usePendingActions();
const filters = ref<WorkflowFilter[]>([]);
const loading = ref(true);
const adding = ref(false);
const error = ref(false);
const loadError = ref(false);
const form = reactive<{ mode: WorkflowFilter['mode']; pattern: string }>({ mode: 'ALLOW', pattern: '' });
const filterModeOptions = computed(() => [
  { label: t('repositoryDetails.allow'), value: 'ALLOW' },
  { label: t('repositoryDetails.deny'), value: 'DENY' },
]);
const rows = computed<FilterRow[]>(() => filters.value.map((filter) => ({ ...filter })));
const columnDefinition = computed<ColumnDefinition<FilterRow>[]>(() => [
  { accessorKey: 'mode', header: t('repositoryDetails.mode'), id: 'mode' },
  { accessorKey: 'pattern', header: t('repositoryDetails.pattern'), id: 'pattern' },
  { header: t('repositoryDetails.actions'), id: 'actions', width: 120 },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('repositoryDetails.mode'), value: 'mode' },
  { label: t('repositoryDetails.pattern'), value: 'pattern' },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  {
    format: (value) => t(value === 'DENY' ? 'repositoryDetails.deny' : 'repositoryDetails.allow'),
    label: t('repositoryDetails.mode'),
    value: 'mode',
  },
]);
const table = useLocalTable<FilterRow>({
  columnDefinition,
  failed: loadError,
  groupFields,
  loading,
  name: 'repository-workflow-filters',
  rows,
});

/** Load filters attached to the displayed repository. */
async function load(): Promise<void> {
  loading.value = true;
  try {
    const { data } = await api.repositories.listWorkflowFilters(props.repositoryId);
    filters.value = data;
    loadError.value = false;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

/** Validate and create a repository-scoped workflow filter. */
async function addWorkflowFilter(): Promise<void> {
  if (!form.pattern.trim()) return;

  adding.value = true;
  error.value = false;
  try {
    const { data } = await api.repositories.createWorkflowFilter(props.repositoryId, {
      mode: form.mode,
      pattern: form.pattern,
    });
    filters.value = [...filters.value, data].sort((left, right) => left.pattern.localeCompare(right.pattern));
    form.pattern = '';
  } catch {
    error.value = true;
  } finally {
    adding.value = false;
  }
}

/** Delete a workflow filter without reloading the unchanged table rows. */
async function removeWorkflowFilter(filterId: string): Promise<void> {
  await runPendingAction(filterId, async () => {
    error.value = false;
    try {
      await api.repositories.deleteWorkflowFilter(props.repositoryId, filterId);
      filters.value = filters.value.filter((filter) => filter.id !== filterId);
    } catch {
      error.value = true;
    }
  });
}

usePageErrors([{ failed: loadError, label: () => t('repositoryDetails.workflowFilters'), retry: load }]);
onMounted(() => void load());
</script>
