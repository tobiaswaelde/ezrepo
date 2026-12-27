<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-package-open', label: $t('packageUpdates.title') },
    ]"
    :description="$t('packageUpdates.description')"
    :padded="false"
    :title="$t('packageUpdates.title')"
  >
    <template #actions>
      <UInput
        v-model="search"
        class="w-40 sm:w-56"
        icon="i-lucide-search"
        :aria-label="$t('packageUpdates.search')"
        :placeholder="$t('packageUpdates.search')"
      />
      <USwitch v-if="canReadSecurity" v-model="securityOnly" :label="$t('packageUpdates.securityOnly')" />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        variant="soft"
        :aria-label="$t('dashboard.refresh')"
        :loading="loading || overviewLoading"
        @click="refreshAll"
      />
      <QTableSorting v-model:sorting="sorting" :fields="sortableFields" shortcuts />
      <QTableFiltering v-model:filtering="filtering" :fields="filterFields" shortcuts />
      <QTableOptions
        v-model:column-order="columnOrder"
        v-model:column-pinning="columnPinning"
        v-model:invisible-columns="columnVisibility"
        :columns="columnDefinition"
        shortcuts
      />
    </template>

    <div class="space-y-4 p-4 sm:p-6">
      <ModulesUpdatesInventoryAlert v-if="overview" :inventories="overview.inventories" />
      <UAlert
        v-if="tableError || overviewError"
        color="error"
        icon="i-lucide-circle-alert"
        variant="subtle"
        :title="$t('packageUpdates.loadError')"
      />
      <ModulesWorkItemsSummaryCards
        :loading="overviewLoading && !overview"
        :metrics="summaryMetrics"
        :title="$t('packageUpdates.summary')"
      />
      <UButton
        v-if="repositoryId"
        color="neutral"
        size="sm"
        to="/updates"
        trailing-icon="i-lucide-x"
        variant="subtle"
        :aria-label="$t('packageUpdates.clearRepository')"
        :label="repositoryName ?? $t('packageUpdates.clearRepository')"
      />
    </div>

    <UTable
      sticky
      v-model:column-pinning="columnPinning"
      class="min-h-0 flex-1 overflow-x-auto"
      :columns="columns"
      :data="items"
      :empty="$t('packageUpdates.empty')"
      :loading="loading"
      :ui="{ th: 'first:pl-6 whitespace-nowrap bg-neutral-100 dark:bg-neutral-950/20', td: 'first:pl-6' }"
    >
      <template #packageName-cell="{ row }">
        <div class="flex items-center gap-2">
          <span class="font-medium text-highlighted">{{ row.original.packageName }}</span>
          <UBadge
            v-if="row.original.fixesSecurityAlert"
            color="error"
            icon="i-lucide-shield-alert"
            variant="subtle"
            :title="$t('packageUpdates.securityHint')"
          >
            {{ $t('packageUpdates.securityBadge') }}
          </UBadge>
        </div>
      </template>
      <template #currentVersion-cell="{ row }">
        <span class="font-mono text-xs">{{ row.original.currentVersion }}</span>
      </template>
      <template #newVersion-cell="{ row }">
        <span class="font-mono text-xs text-highlighted">{{ row.original.newVersion }}</span>
      </template>
      <template #updateType-cell="{ row }">
        <UBadge variant="subtle" :color="row.original.updateType === 'MAJOR' ? 'warning' : 'neutral'">
          {{ $t(`packageUpdates.types.${row.original.updateType}`) }}
        </UBadge>
      </template>
      <template #repositoryName-cell="{ row }">
        {{ row.original.repositoryOwner }}/{{ row.original.repositoryName }}
      </template>
      <template #manifest-cell="{ row }">
        <span class="font-mono text-xs">{{ row.original.manifest }}</span>
      </template>
      <template #createdAt-cell="{ row }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatDateTime(row.original.createdAt) }}</span>
      </template>
    </UTable>
    <QTablePagination
      v-model:items-per-page="itemsPerPage"
      v-model:page="page"
      class="border-t border-default"
      :total-items="totalItems"
      shortcuts
    />
  </LayoutPage>
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { refDebounced } from '@vueuse/core';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useTable } from '~/composables/api/table';
import { useDateTime } from '~/composables/use-date-time';
import type { PackageUpdate, PackageUpdateOverview } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type UpdateRow = PackageUpdate & Record<string, unknown>;
type UpdateColumn = ColumnDefinition<UpdateRow> & { header: string; id: string };
const { t } = useI18n();
const api = useEzRepoApi();
const route = useRoute();
const { formatDateTime } = useDateTime();
const search = ref('');
const debouncedSearch = refDebounced(search, 250);
const securityOnly = ref(false);
const overview = ref<PackageUpdateOverview | null>(null);
const overviewLoading = ref(true);
const overviewError = ref(false);
const canReadSecurity = computed(() => typeof overview.value?.security === 'number');
const repositoryId = computed(() =>
  typeof route.query.repositoryId === 'string' ? route.query.repositoryId : undefined,
);
const repositories = computed(() =>
  (overview.value?.inventories ?? []).map((inventory) => ({
    label: `${inventory.repositoryOwner}/${inventory.repositoryName}`,
    value: inventory.repositoryId,
  })),
);
const repositoryName = computed(() => repositories.value.find(({ value }) => value === repositoryId.value)?.label);
const columnDefinition = computed<UpdateColumn[]>(() => [
  { accessorKey: 'packageName', header: t('packageUpdates.columns.package'), id: 'packageName' },
  { accessorKey: 'currentVersion', header: t('packageUpdates.columns.currentVersion'), id: 'currentVersion' },
  { accessorKey: 'newVersion', header: t('packageUpdates.columns.newVersion'), id: 'newVersion' },
  { accessorKey: 'updateType', header: t('packageUpdates.columns.updateType'), id: 'updateType' },
  { accessorKey: 'repositoryName', header: t('packageUpdates.columns.repository'), id: 'repositoryName' },
  { accessorKey: 'manifest', header: t('packageUpdates.columns.manifest'), id: 'manifest' },
  { accessorKey: 'manager', header: t('packageUpdates.columns.manager'), id: 'manager' },
  { accessorKey: 'createdAt', header: t('packageUpdates.columns.found'), id: 'createdAt' },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('packageUpdates.columns.package'), value: 'packageName' },
  { label: t('packageUpdates.columns.updateType'), value: 'updateType' },
  { label: t('packageUpdates.columns.found'), value: 'createdAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('packageUpdates.columns.updateType'),
    type: FilterFieldType.Enum,
    value: 'updateType',
    values: ['MAJOR', 'MINOR', 'PATCH'].map((value) => ({ label: t(`packageUpdates.types.${value}`), value })),
  },
  {
    label: t('packageUpdates.columns.repository'),
    type: FilterFieldType.Enum,
    value: 'repositoryId',
    values: repositories.value,
  },
  {
    label: t('packageUpdates.columns.manager'),
    type: FilterFieldType.Enum,
    value: 'manager',
    values: (overview.value?.managers ?? []).map((value) => ({ label: value, value })),
  },
]);
const staticFilter = computed(() => ({
  AND: [
    ...(repositoryId.value ? [{ repositoryId: repositoryId.value }] : []),
    ...(securityOnly.value ? [{ fixesSecurityAlert: true }] : []),
    ...(debouncedSearch.value.trim()
      ? [{ packageName: { contains: debouncedSearch.value.trim(), mode: 'insensitive' } }]
      : []),
  ],
}));
const {
  columnOrder,
  columnPinning,
  columnVisibility,
  columns,
  error: tableError,
  filtering,
  initialize,
  items,
  itemsPerPage,
  loading,
  page,
  refresh,
  sorting,
  totalItems,
} = useTable({
  columnDefinition,
  defaultItemsPerPage: 25,
  endpoint: 'package-updates',
  name: 'package-updates',
  staticFields: ['id', 'repositoryOwner', 'fixesSecurityAlert'],
  staticFilter,
});
const summaryMetrics = computed(() => [
  {
    icon: 'i-lucide-package-open',
    label: t('packageUpdates.available'),
    value: String(overview.value?.available ?? '—'),
  },
  ...(canReadSecurity.value
    ? [
        {
          icon: 'i-lucide-shield-alert',
          label: t('packageUpdates.security'),
          value: String(overview.value?.security),
        },
      ]
    : []),
  { icon: 'i-lucide-arrow-big-up', label: t('packageUpdates.major'), value: String(overview.value?.major ?? '—') },
  {
    icon: 'i-lucide-git-fork',
    label: t('packageUpdates.repositories'),
    value: String(overview.value?.inventories.length ?? '—'),
  },
]);

async function loadOverview(): Promise<void> {
  overviewLoading.value = true;
  overviewError.value = false;
  try {
    overview.value = (await api.packageUpdates.overview()).data;
  } catch {
    overviewError.value = true;
  } finally {
    overviewLoading.value = false;
  }
}

async function refreshAll(): Promise<void> {
  await Promise.all([refresh(), loadOverview()]);
}

onMounted(() => {
  void initialize();
  void loadOverview();
});
useHead({ title: computed(() => t('packageUpdates.title')) });
</script>
