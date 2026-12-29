<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-list-tree', label: $t('layout.workflowRuns'), to: '/workflow-runs' },
      { icon: 'i-lucide-shield-alert', label: $t('awaitingApproval.title') },
    ]"
    :description="$t('awaitingApproval.description')"
    :padded="false"
    :title="$t('awaitingApproval.title')"
  >
    <template #actions>
      <UInput
        v-model="search"
        class="w-36 sm:w-56"
        icon="i-lucide-search"
        :aria-label="$t('awaitingApproval.searchPlaceholder')"
        :placeholder="$t('awaitingApproval.searchPlaceholder')"
      />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        variant="soft"
        :aria-label="$t('dashboard.refresh')"
        :label="$t('dashboard.refresh')"
        :loading="loading || refreshing"
        @click="refresh"
      />
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
    </template>

    <template #alerts>
      <UAlert
        color="warning"
        data-guide="approval-notice"
        data-provider-approval-notice
        icon="i-lucide-info"
        variant="subtle"
        :description="$t('awaitingApproval.providerApprovalDescription')"
        :title="$t('awaitingApproval.providerApprovalTitle')"
      />
    </template>

    <CommonDataTable
      data-awaiting-approval-table
      flexible-column="displayTitle"
      :empty="$t('awaitingApproval.empty')"
      :label="$t('awaitingApproval.title')"
      :table="table"
    >
      <template #displayTitle-cell="{ item }">
        <span class="font-medium">{{ item.displayTitle }}</span>
      </template>
      <template #repositoryName-cell="{ item }">
        <span>{{ item.repositoryOwner }}/{{ item.repositoryName }}</span>
      </template>
      <template #providerType-cell="{ item }">
        <EnumsProviderTypeBadge variant="subtle" :value="item.providerType" />
      </template>
      <template #providerCreatedAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatDateTime(item.providerCreatedAt) }}</span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end gap-2">
          <UTooltip v-if="item.reviewUrl" :text="$t('awaitingApproval.openReview')">
            <UButton
              color="neutral"
              icon="i-tabler-external-link"
              rel="noreferrer"
              size="sm"
              target="_blank"
              variant="ghost"
              :aria-label="$t('awaitingApproval.openReview')"
              :label="$t('awaitingApproval.openReview')"
              :to="item.reviewUrl"
            />
          </UTooltip>
          <UTooltip :text="$t('awaitingApproval.approveInProvider')">
            <UButton
              color="warning"
              icon="i-tabler-external-link"
              rel="noreferrer"
              size="sm"
              target="_blank"
              variant="soft"
              :aria-label="$t('awaitingApproval.approveInProvider')"
              :label="$t('awaitingApproval.approveInProvider')"
              :to="item.url"
            />
          </UTooltip>
        </div>
      </template>
    </CommonDataTable>
  </LayoutPage>
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { refDebounced } from '@vueuse/core';
import { computed, onMounted, ref } from 'vue';

import { useDataTable, type DataTableGroupField, type DataTableRow } from '~/composables/api/data-table';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useProviderType } from '~/composables/enums/provider-type';
import { useDateTime } from '~/composables/use-date-time';
import { providerTypes } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type RunRow = DataTableRow<'workflow-runs/awaiting-approval'>;

definePageMeta({ fullWidth: true });

const { t } = useI18n();
const { formatDateTime } = useDateTime();
const { getLabel: getProviderTypeLabel } = useProviderType();
const { commonFields, workflowRunFields } = useTableGroups();
const search = ref('');
const debouncedSearch = refDebounced(search, 250);
const columnDefinition = computed<ColumnDefinition<RunRow>[]>(() => [
  { accessorKey: 'displayTitle', header: t('dashboard.workflow'), id: 'displayTitle' },
  { accessorKey: 'repositoryName', header: t('repositories.columns.name'), id: 'repositoryName', width: 220 },
  { accessorKey: 'providerType', header: t('repositories.addSteps.provider'), id: 'providerType' },
  {
    accessorKey: 'providerCreatedAt',
    header: t('awaitingApproval.waitingSince'),
    id: 'providerCreatedAt',
    width: 200,
  },
  { enableHiding: false, header: t('repositories.columns.actions'), id: 'actions', width: 380 },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('dashboard.workflow'), value: 'displayTitle' },
  { label: t('awaitingApproval.waitingSince'), value: 'providerCreatedAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('workflowRuns.filters.provider'),
    type: FilterFieldType.Enum,
    value: 'repository.providerAccount.providerType',
    values: providerTypes.map((providerType) => ({ label: getProviderTypeLabel(providerType), value: providerType })),
  },
]);
const groupFields = computed<DataTableGroupField[]>(() => [...commonFields.value, ...workflowRunFields.value]);
const table = useDataTable<RunRow>({
  columnDefinition,
  defaultItemsPerPage: 25,
  endpoint: 'workflow-runs/awaiting-approval',
  groupFields,
  name: 'awaiting-approval',
  params: computed(() => ({ search: debouncedSearch.value.trim() || undefined })),
  staticFields: ['id', 'repositoryOwner', 'reviewUrl', 'url'],
});
const { error, initialize, loading, refresh, refreshing } = table;

useHead({ title: computed(() => t('awaitingApproval.title')) });
usePageErrors([{ failed: () => Boolean(error.value), label: () => t('awaitingApproval.title'), retry: refresh }]);
onMounted(() => void initialize());
</script>
