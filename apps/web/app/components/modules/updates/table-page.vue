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
        :loading="loading || refreshing || overviewLoading"
        @click="refreshAll"
      />
      <UButton
        v-if="canApprove"
        data-guide="update-approve"
        icon="i-lucide-list-checks"
        :label="$t('updateRequests.approveBundle')"
        @click="bundleOpen = true"
      />
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
    </template>

    <template #alerts>
      <ModulesUpdatesInventoryAlert v-if="overview" :inventories="overview.inventories" />
      <ModulesUpdatesAvailabilityAlert :repositories="repositoryStatuses" />
    </template>

    <div class="space-y-4 p-4 sm:p-6">
      <ModulesWorkItemsSummaryCards
        data-guide="update-summary"
        :loading="overviewLoading && !overview"
        :metrics="summaryMetrics"
        :title="$t('packageUpdates.summary')"
      />
      <ModulesUpdatesRequestList data-guide="update-requests" :requests="requests" />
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

    <!-- The table decides only once whether it has a leading column, so it starts again with the permission. -->
    <CommonDataTable
      :key="String(canApprove)"
      flexible-column="packageName"
      :empty="$t('packageUpdates.empty')"
      :label="$t('packageUpdates.title')"
      :table="table"
    >
      <template v-if="canApprove" #leading-header="{ items: shown }">
        <UCheckbox
          :aria-label="$t('updateRequests.selectShown')"
          :disabled="approvable(shown).length === 0"
          :model-value="selection.stateOf(approvable(shown))"
          @update:model-value="selection.toggleAll(approvable(shown))"
        />
      </template>
      <template v-if="canApprove" #leading="{ item }">
        <UCheckbox
          v-if="item && canSelect(item)"
          :aria-label="$t('updateRequests.selectUpdate', { package: item.packageName, version: item.newVersion })"
          :model-value="selection.selectedIds.value.has(item.id)"
          @update:model-value="selection.toggle(item)"
        />
      </template>
      <template #packageName-cell="{ item }">
        <div class="flex items-center gap-2">
          <span class="font-medium text-highlighted">{{ item.packageName }}</span>
          <UBadge
            v-if="item.fixesSecurityAlert"
            color="error"
            icon="i-lucide-shield-alert"
            variant="subtle"
            :title="$t('packageUpdates.securityHint')"
          >
            {{ $t('packageUpdates.securityBadge') }}
          </UBadge>
        </div>
      </template>
      <template #currentVersion-cell="{ item }">
        <span class="font-mono text-xs">{{ item.currentVersion }}</span>
      </template>
      <template #newVersion-cell="{ item }">
        <span class="font-mono text-xs text-highlighted">{{ item.newVersion }}</span>
      </template>
      <template #updateType-cell="{ item }">
        <UBadge variant="subtle" :color="item.updateType === 'MAJOR' ? 'warning' : 'neutral'">
          {{ $t(`packageUpdates.types.${item.updateType}`) }}
        </UBadge>
      </template>
      <template #repositoryName-cell="{ item }">{{ item.repositoryOwner }}/{{ item.repositoryName }}</template>
      <template #manifest-cell="{ item }">
        <span class="font-mono text-xs">{{ item.manifest }}</span>
      </template>
      <template #createdAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatDateTime(item.createdAt) }}</span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end">
          <UButton
            v-if="item.activeRequestId && item.activeRequestState"
            data-row-link
            size="sm"
            variant="soft"
            :color="getColor(item.activeRequestState)"
            :label="$t(`updateRequests.states.${item.activeRequestState}`)"
            :to="`/updates/${item.activeRequestId}`"
          />
          <UButton
            v-else-if="canSelect(item)"
            icon="i-lucide-check"
            size="sm"
            variant="soft"
            :aria-label="`${$t('updateRequests.approve')} ${item.packageName} ${item.newVersion}`"
            :label="$t('updateRequests.approve')"
            @click="openPlan([item])"
          />
        </div>
      </template>
    </CommonDataTable>
    <ModulesUpdatesSelectionBar
      v-if="selection.selected.value.length > 0"
      :count="selection.selected.value.length"
      @approve="openPlan(selection.selected.value)"
      @clear="selection.clear()"
    />
  </LayoutPage>

  <ModulesUpdatesApprovalDialog
    v-model:open="bundleOpen"
    :initial-repository-id="repositoryId"
    :repositories="approvableRepositories"
    @approved="handleApproved"
  />
  <ModulesUpdatesApprovalPlanDialog v-model:open="planOpen" :updates="plannedUpdates" @finished="handleApproved" />
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { refDebounced, useDocumentVisibility, useIntervalFn } from '@vueuse/core';

import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useUpdateSelection } from '~/composables/app/update-selection';
import { useUpdateRequestState } from '~/composables/enums/update-request-state';
import { useDateTime } from '~/composables/use-date-time';
import type {
  PackageUpdate,
  PackageUpdateOverview,
  UpdateRepositoryStatus,
  UpdateRequest,
} from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type UpdateRow = PackageUpdate & Record<string, unknown>;
type UpdateColumn = ColumnDefinition<UpdateRow> & { header: string; id: string };
const refreshIntervalMs = 15_000;
const { t } = useI18n();
const toast = useToast();
const api = useEzRepoApi();
const route = useRoute();
const { formatDateTime } = useDateTime();
const { getColor, isActive } = useUpdateRequestState();
const visibility = useDocumentVisibility();
const { commonFields, enumField } = useTableGroups();
const search = ref('');
const debouncedSearch = refDebounced(search, 250);
const securityOnly = ref(false);
const overview = ref<PackageUpdateOverview | null>(null);
const overviewLoading = ref(true);
const overviewError = ref(false);
const repositoryStatuses = ref<UpdateRepositoryStatus[]>([]);
const requests = ref<UpdateRequest[]>([]);
const requestsError = ref(false);
const bundleOpen = ref(false);
const planOpen = ref(false);
const plannedUpdates = ref<PackageUpdate[]>([]);
const selection = useUpdateSelection();
const approvableRepositories = computed(() =>
  repositoryStatuses.value.filter(({ blocker, canManage }) => canManage && !blocker),
);
const approvableIds = computed(() => new Set(approvableRepositories.value.map((status) => status.repositoryId)));
const canApprove = computed(() => approvableRepositories.value.length > 0);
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
  { enableHiding: false, header: t('repositories.columns.actions'), id: 'actions' },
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
const groupFields = computed<DataTableGroupField[]>(() => [
  enumField('updateType', t('packageUpdates.columns.updateType'), 'packageUpdates.types'),
  ...commonFields.value,
  { label: t('packageUpdates.columns.manager'), value: 'manager' },
  { label: t('packageUpdates.columns.package'), value: 'packageName' },
  enumField('state', t('packageUpdates.columns.state'), 'packageUpdates.states'),
  { hidden: !canReadSecurity.value, label: t('packageUpdates.security'), value: 'fixesSecurityAlert' },
]);
const table = useDataTable<UpdateRow>({
  columnDefinition,
  defaultItemsPerPage: 25,
  endpoint: 'package-updates',
  groupFields,
  name: 'package-updates',
  staticFields: [
    'id',
    'repositoryId',
    'repositoryOwner',
    'fixesSecurityAlert',
    'activeRequestId',
    'activeRequestState',
  ],
  staticFilter,
});
const { error: tableError, grouping, initialize, items, loading, refresh, refreshing, reload } = table;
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

usePageErrors([
  { failed: () => Boolean(tableError.value), label: () => t('packageUpdates.title'), retry: refresh },
  { failed: overviewError, label: () => t('pageErrors.parts.summary'), retry: loadOverview },
  { failed: requestsError, label: () => t('updateRequests.listTitle'), retry: loadRequests },
]);

async function loadOverview(): Promise<void> {
  overviewLoading.value = true;
  try {
    overview.value = (await api.packageUpdates.overview()).data;
    overviewError.value = false;
    // Users can lose the access to alerts after they grouped by them.
    if (!canReadSecurity.value && grouping.value.includes('fixesSecurityAlert')) grouping.value = [];
  } catch {
    overviewError.value = true;
  } finally {
    overviewLoading.value = false;
  }
}

/** Load the latest approvals and the repositories in which the user can approve updates. */
async function loadRequests(): Promise<void> {
  try {
    const [recent, repositoriesResponse] = await Promise.all([
      api.updateRequests.listRecent(repositoryId.value),
      api.updateRequests.repositories(),
    ]);
    requests.value = recent.data.items;
    repositoryStatuses.value = repositoriesResponse.data;
    requestsError.value = false;
  } catch {
    requestsError.value = true;
  }
}

/** Decide whether the user can approve an update now. */
function canSelect(update: PackageUpdate): boolean {
  return !update.activeRequestId && approvableIds.value.has(update.repositoryId);
}

/** Return the shown updates that the user can approve. */
function approvable(updates: unknown): PackageUpdate[] {
  return (updates as PackageUpdate[]).filter(canSelect);
}

/** Show the planned pull requests for updates before they are approved. */
function openPlan(updates: PackageUpdate[]): void {
  plannedUpdates.value = updates;
  planOpen.value = true;
}

/** Stop offering updates, for example because they were approved. */
function removeUpdates(ids: ReadonlySet<string>): void {
  selection.clear(ids);
  // A closing dialog keeps its content.
  if (planOpen.value) plannedUpdates.value = plannedUpdates.value.filter(({ id }) => !ids.has(id));
}

/** Stay in the table and show the new state of approved updates. */
async function handleApproved(approvedIds: string[]): Promise<void> {
  if (approvedIds.length > 0) {
    removeUpdates(new Set(approvedIds));
    toast.add({ color: 'success', title: t('updateRequests.approved', { count: approvedIds.length }) });
  }
  // A failed approval can still have reached the API, so the table is loaded again in every case.
  await Promise.all([reload(), loadOverview(), loadRequests()]);
}

let updatingProgress = false;

/** Show the current progress while an approved update is running and somebody can see the page. */
async function updateProgress(): Promise<void> {
  const running =
    items.value.some(({ activeRequestId }) => activeRequestId) || requests.value.some(({ state }) => isActive(state));
  if (!running || updatingProgress || visibility.value !== 'visible') return;
  updatingProgress = true;
  try {
    await Promise.all([reload(), loadRequests()]);
  } finally {
    updatingProgress = false;
  }
}

async function refreshAll(): Promise<void> {
  await Promise.all([refresh(), loadOverview(), loadRequests()]);
}

useIntervalFn(() => void updateProgress(), refreshIntervalMs);
onMounted(() => {
  void initialize();
  void loadOverview();
});
watch(repositoryId, () => void loadRequests(), { immediate: true });
// Updates that somebody else approved, or whose answer got lost, are in progress and cannot be approved again.
watch(items, (updates) => {
  removeUpdates(new Set(updates.filter(({ activeRequestId }) => activeRequestId).map(({ id }) => id)));
  if (plannedUpdates.value.length === 0) planOpen.value = false;
});
useHead({ title: computed(() => t('packageUpdates.title')) });
</script>
