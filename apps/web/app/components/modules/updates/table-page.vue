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
        v-if="approvableRepositories.length > 0"
        data-guide="update-approve"
        icon="i-lucide-list-checks"
        :label="$t('updateRequests.approveBundle')"
        @click="openApproval()"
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

    <!-- The table arranges its columns only once, so it starts again when the checkboxes appear. -->
    <CommonDataTable
      :key="String(canApprove)"
      flexible-column="packageName"
      :empty="$t('packageUpdates.empty')"
      :item-link="(item) => (item.activeRequestId ? `/updates/${item.activeRequestId}` : undefined)"
      :label="$t('packageUpdates.title')"
      :table="table"
    >
      <template v-if="canApprove" #leading-header>
        <UCheckbox
          :aria-label="$t('updateRequests.selectAllVisible')"
          :disabled="selectableItems.length === 0"
          :model-value="visibleSelection"
          @update:model-value="toggleVisible"
        />
      </template>
      <template v-if="canApprove" #leading="{ item }">
        <UCheckbox
          v-if="item && isSelectable(item)"
          :aria-label="$t('updateRequests.selectUpdate', { name: `${item.packageName} ${item.newVersion}` })"
          :model-value="selectedIds.has(item.id)"
          @update:model-value="toggleUpdate(item, $event === true)"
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
          <ModulesUpdatesRequestStateLink
            v-if="item.activeRequestId && item.activeRequestState"
            :request-id="item.activeRequestId"
            :state="item.activeRequestState"
          />
          <UButton
            v-else-if="approvableIds.has(item.repositoryId)"
            icon="i-lucide-check"
            size="sm"
            variant="soft"
            :aria-label="`${$t('updateRequests.approve')} ${item.packageName} ${item.newVersion}`"
            :label="$t('updateRequests.approve')"
            @click="openApproval([item])"
          />
        </div>
      </template>
    </CommonDataTable>
    <ModulesUpdatesSelectionBar
      v-if="selection.length > 0"
      :count="selection.length"
      @approve="openApproval(selection)"
      @clear="selection = []"
    />
  </LayoutPage>

  <ModulesUpdatesApprovalDialog
    v-model:open="approvalOpen"
    :initial-repository-id="repositoryId"
    :repositories="approvableRepositories"
    :updates="approvalUpdates"
    @approved="showProgress"
  />
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { refDebounced, useDocumentVisibility, useIntervalFn } from '@vueuse/core';

import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useUpdateRequestState } from '~/composables/enums/update-request-state';
import { useDateTime } from '~/composables/use-date-time';
import type {
  PackageUpdate,
  PackageUpdateOverview,
  UpdateRepositoryStatus,
  UpdateRequest,
} from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';
import { selectAllUpdates, selectUpdates } from '~/util/update-approval';

type UpdateRow = PackageUpdate & Record<string, unknown>;
type UpdateColumn = ColumnDefinition<UpdateRow> & { header: string; id: string };
const refreshIntervalMs = 15_000;
const { t } = useI18n();
const api = useEzRepoApi();
const route = useRoute();
const { formatDateTime } = useDateTime();
const { commonFields, enumField } = useTableGroups();
const { isActive } = useUpdateRequestState();
const visibility = useDocumentVisibility();
const search = ref('');
const debouncedSearch = refDebounced(search, 250);
const securityOnly = ref(false);
const overview = ref<PackageUpdateOverview | null>(null);
const overviewLoading = ref(true);
const overviewError = ref(false);
const repositoryStatuses = ref<UpdateRepositoryStatus[]>([]);
const requests = ref<UpdateRequest[]>([]);
const requestsError = ref(false);
const approvalOpen = ref(false);
const approvalUpdates = ref<PackageUpdate[]>();
const selection = ref<PackageUpdate[]>([]);
const selectedIds = computed(() => new Set(selection.value.map(({ id }) => id)));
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
const { error: tableError, grouping, initialize, items, loading, refresh, refreshing, reload, updateRow } = table;
const selectableItems = computed(() => items.value.filter(isSelectable));
const visibleSelection = computed(() => {
  const count = selectableItems.value.filter(({ id }) => selectedIds.value.has(id)).length;
  if (count === 0) return false;
  // Only one version of a package can be selected, so a full selection may leave out rows.
  return selectAllUpdates(selection.value, selectableItems.value).length === selection.value.length
    ? true
    : 'indeterminate';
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

usePageErrors([
  { failed: () => Boolean(tableError.value), label: () => t('packageUpdates.title'), retry: refresh },
  { failed: overviewError, label: () => t('pageErrors.parts.summary'), retry: () => loadOverview() },
  { failed: requestsError, label: () => t('updateRequests.listTitle'), retry: loadRequests },
]);

async function loadOverview(background = false): Promise<void> {
  overviewLoading.value = !background;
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

/** Check whether the user can approve an update that is not in progress. */
function isSelectable(update: PackageUpdate): boolean {
  return !update.activeRequestId && approvableIds.value.has(update.repositoryId);
}

function toggleUpdate(update: PackageUpdate, selected: boolean): void {
  selection.value = selected
    ? selectUpdates(selection.value, [update])
    : selection.value.filter(({ id }) => id !== update.id);
}

function toggleVisible(): void {
  const visibleIds = new Set(selectableItems.value.map(({ id }) => id));
  selection.value =
    visibleSelection.value === true
      ? selection.value.filter(({ id }) => !visibleIds.has(id))
      : selectAllUpdates(selection.value, selectableItems.value);
}

/** Open the approval of the given updates, or of a bundle without them. */
function openApproval(updates?: PackageUpdate[]): void {
  // The selection changes while the dialog approves one pull request after the other.
  approvalUpdates.value = updates && [...updates];
  approvalOpen.value = true;
}

/** Show an approved request in the table, and load the current state in the background. */
function showProgress(request: UpdateRequest, updates: PackageUpdate[]): void {
  for (const update of updates)
    updateRow({ ...update, activeRequestId: request.id, activeRequestState: request.state });
  const approvedIds = new Set(updates.map(({ id }) => id));
  selection.value = selection.value.filter(({ id }) => !approvedIds.has(id));
  void reload();
  void loadRequests();
}

/** Follow active updates without the loading state of a refresh by the user. */
async function refreshProgress(): Promise<void> {
  if (followsProgress.value) await Promise.all([reload(), loadOverview(true), loadRequests()]);
}

async function refreshAll(): Promise<void> {
  await Promise.all([refresh(), loadOverview(), loadRequests()]);
}

const followsProgress = computed(
  () =>
    visibility.value === 'visible' &&
    (items.value.some(({ activeRequestId }) => activeRequestId) || requests.value.some(({ state }) => isActive(state))),
);
useIntervalFn(() => void refreshProgress(), refreshIntervalMs);
// Rows on other pages keep their selection. Their current state is known again when they are visible.
watch(items, (rows) => {
  const unavailable = new Set(rows.filter((row) => !isSelectable(row)).map(({ id }) => id));
  if (selection.value.some(({ id }) => unavailable.has(id)))
    selection.value = selection.value.filter(({ id }) => !unavailable.has(id));
});
onMounted(() => {
  void initialize();
  void loadOverview();
});
watch(repositoryId, () => void loadRequests(), { immediate: true });
useHead({ title: computed(() => t('packageUpdates.title')) });
</script>
