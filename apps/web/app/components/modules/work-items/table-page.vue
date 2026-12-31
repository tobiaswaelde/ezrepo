<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: kindIcon, label: pageTitle },
    ]"
    :description="pageDescription"
    :padded="false"
    :title="pageTitle"
  >
    <template #actions>
      <UInput
        v-model="search"
        class="w-40 sm:w-56"
        data-guide="work-item-search"
        icon="i-lucide-search"
        :aria-label="$t('workItems.search')"
        :placeholder="$t('workItems.searchPlaceholder')"
      />
      <USelectMenu
        v-model="selectedLabels"
        multiple
        class="w-40"
        :items="filterOptions.labels"
        :placeholder="$t('workItems.labels')"
        :aria-label="$t('workItems.labels')"
      />
      <UInput v-model="updatedFrom" class="w-36" type="date" :aria-label="$t('workItems.updatedFrom')" />
      <UInput v-model="updatedTo" class="w-36" type="date" :aria-label="$t('workItems.updatedTo')" />
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        variant="soft"
        :aria-label="$t('dashboard.refresh')"
        :loading="loading || refreshing || summaryLoading"
        @click="refreshAll"
      />
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
    </template>

    <div class="p-4 sm:p-6">
      <UButton
        v-if="activeDashboardPreset"
        class="mb-4"
        color="primary"
        icon="i-tabler-filter"
        trailing-icon="i-lucide-x"
        variant="soft"
        :aria-label="activeDashboardPresetLabel"
        :label="activeDashboardPresetLabel"
        @click="clearDashboardPreset"
      />
      <ModulesWorkItemsSummaryCards
        data-guide="work-item-summary"
        :loading="summaryLoading"
        :metrics="summaryMetrics"
        :title="$t('workItems.summary')"
      />
    </div>
    <CommonDataTable
      flexible-column="title"
      :empty="$t('workItems.empty')"
      :item-link="(item) => `/${endpoint}/${item.id}`"
      :label="pageTitle"
      :table="table"
    >
      <template #number-cell="{ item }">
        <span class="font-mono text-xs">#{{ item.number }}</span>
      </template>
      <template #title-cell="{ item }">
        <NuxtLink class="font-medium hover:underline" :to="`/${endpoint}/${item.id}`">
          {{ item.title }}
        </NuxtLink>
      </template>
      <template #repositoryName-cell="{ item }">{{ item.repositoryOwner }}/{{ item.repositoryName }}</template>
      <template #providerType-cell="{ item }">
        <EnumsProviderTypeBadge variant="subtle" :value="item.providerType" />
      </template>
      <template #state-cell="{ item }">
        <UBadge color="neutral" variant="subtle">{{ $t(`workItems.states.${item.state}`) }}</UBadge>
      </template>
      <template #author-cell="{ item }">{{ item.author?.username ?? '—' }}</template>
      <template #labels-cell="{ item }"><ModulesWorkItemsLabels :labels="item.labels" /></template>
      <template #providerUpdatedAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatDateTime(item.providerUpdatedAt) }}</span>
      </template>
      <template #workflowStatus-cell="{ item }">
        <UBadge
          v-if="'workflowStatus' in item"
          variant="subtle"
          :color="item.workflowStatus === 'FAILED' ? 'error' : 'neutral'"
        >
          {{ $t(`workItems.workflowStatuses.${item.workflowStatus}`) }}
        </UBadge>
      </template>
      <template #workflowApprovalRequired-cell="{ item }">
        <UBadge
          v-if="'workflowApprovalRequired' in item && item.workflowApprovalRequired"
          color="warning"
          variant="subtle"
        >
          {{ $t('pullRequests.approvalRequired') }}
        </UBadge>
        <span v-else>—</span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end">
          <UButton
            color="neutral"
            icon="i-tabler-external-link"
            rel="noreferrer"
            target="_blank"
            variant="ghost"
            :aria-label="$t('dashboard.openProvider')"
            :to="item.url"
          />
        </div>
      </template>
    </CommonDataTable>
  </LayoutPage>
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { refDebounced } from '@vueuse/core';
import { defineProps } from 'vue';
import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useProviderType } from '~/composables/enums/provider-type';
import { useDateTime } from '~/composables/use-date-time';
import {
  providerTypes,
  type Issue,
  type IssueSummary,
  type PullRequest,
  type PullRequestSummary,
  type WorkItemFilterOptions,
} from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';
import {
  emptyDashboardFiltering,
  resolveWorkItemDashboardPreset,
  type WorkItemDashboardPresetName,
} from '~/utils/dashboard-table-presets';
import { loadWorkflowRunRepositoryFilterOptions } from '~/utils/workflow-run-filtering';

const props = defineProps<{ kind: 'issue' | 'pull-request' }>();
type WorkItemRow = (Issue | PullRequest) & Record<string, unknown>;
type WorkItemTableColumn = ColumnDefinition<WorkItemRow> & { header: string; id: string };
const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const api = useEzRepoApi();
const { formatDateTime } = useDateTime();
const { commonFields, enumField } = useTableGroups();
const { getLabel: getProviderTypeLabel } = useProviderType();
const search = ref('');
const debouncedSearch = refDebounced(search, 250);
const selectedLabels = ref<string[]>([]);
const updatedFrom = ref('');
const updatedTo = ref('');
const initialDashboardPreset = resolveWorkItemDashboardPreset(props.kind, route.query.preset);
const activeDashboardPreset = ref<WorkItemDashboardPresetName | null>(initialDashboardPreset?.name ?? null);
const dashboardPresetStaticFilter = ref<Record<string, unknown> | undefined>(initialDashboardPreset?.staticFilter);
const filterOptions = ref<WorkItemFilterOptions>({ assignees: [], authors: [], labels: [], milestones: [] });
const repositories = ref<Array<{ label: string; value: string }>>([]);
const summary = ref<IssueSummary | PullRequestSummary | null>(null);
const summaryLoading = ref(true);
const summaryError = ref(false);
const filterOptionsError = ref(false);
const repositoryFilterError = ref(false);
const endpoint: 'issues' | 'pull-requests' = props.kind === 'issue' ? 'issues' : 'pull-requests';
const pageTitle = computed(() => t(props.kind === 'issue' ? 'issues.title' : 'pullRequests.title'));
const pageDescription = computed(() => t(props.kind === 'issue' ? 'issues.description' : 'pullRequests.description'));
const kindIcon = computed(() => (props.kind === 'issue' ? 'i-tabler-circle-dot' : 'i-tabler-git-pull-request'));

const columnDefinition = computed<WorkItemTableColumn[]>(() => [
  { accessorKey: 'number', header: t('workItems.columns.number'), id: 'number' },
  { accessorKey: 'title', header: t('workItems.columns.title'), id: 'title' },
  { accessorKey: 'repositoryName', header: t('repositories.columns.name'), id: 'repositoryName' },
  { accessorKey: 'providerType', header: t('repositories.addSteps.provider'), id: 'providerType' },
  { accessorKey: 'state', header: t('workItems.columns.state'), id: 'state' },
  { accessorKey: 'author', header: t('workItems.columns.author'), id: 'author' },
  { accessorKey: 'labels', header: t('workItems.labels'), id: 'labels' },
  ...(props.kind === 'pull-request'
    ? [
        { accessorKey: 'workflowStatus', header: t('pullRequests.workflowStatus'), id: 'workflowStatus' },
        { accessorKey: 'workflowApprovalRequired', header: t('pullRequests.approval'), id: 'workflowApprovalRequired' },
      ]
    : []),
  { accessorKey: 'providerUpdatedAt', header: t('workItems.columns.updated'), id: 'providerUpdatedAt' },
  { enableHiding: false, header: t('repositories.columns.actions'), id: 'actions' },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('workItems.columns.number'), value: 'number' },
  { label: t('workItems.columns.title'), value: 'title' },
  { label: t('workItems.columns.updated'), value: 'providerUpdatedAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('workItems.columns.state'),
    type: FilterFieldType.Enum,
    value: 'state',
    values: (props.kind === 'issue' ? ['OPEN', 'CLOSED'] : ['OPEN', 'CLOSED', 'MERGED']).map((state) => ({
      label: t(`workItems.states.${state}`),
      value: state,
    })),
  },
  { label: t('workItems.repository'), type: FilterFieldType.Enum, value: 'repositoryId', values: repositories.value },
  {
    label: t('workItems.provider'),
    type: FilterFieldType.Enum,
    value: 'repository.providerAccount.providerType',
    values: providerTypes.map((value) => ({ label: getProviderTypeLabel(value), value })),
  },
  {
    label: t('workItems.columns.author'),
    type: FilterFieldType.Enum,
    value: 'author.username',
    values: filterOptions.value.authors.map((value) => ({ label: value, value })),
  },
  {
    label: t('workItems.assignee'),
    type: FilterFieldType.Enum,
    value: 'assignees.some.actor.username',
    values: filterOptions.value.assignees.map((value) => ({ label: value, value })),
  },
  ...(props.kind === 'issue'
    ? [
        {
          label: t('workItems.milestone'),
          type: FilterFieldType.Enum,
          value: 'milestone',
          values: filterOptions.value.milestones.map((value) => ({ label: value, value })),
        },
      ]
    : [
        { label: t('pullRequests.draft'), type: FilterFieldType.Boolean, value: 'draft' },
        {
          label: t('pullRequests.workflowStatus'),
          type: FilterFieldType.Enum,
          value: 'workflowStatus',
          values: ['PENDING', 'RUNNING', 'SUCCESS', 'FAILED', 'CANCELLED', 'UNKNOWN'].map((value) => ({
            label: t(`workItems.workflowStatuses.${value}`),
            value,
          })),
        },
        { label: t('pullRequests.approval'), type: FilterFieldType.Boolean, value: 'workflowApprovalRequired' },
      ]),
]);
const staticFilter = computed(() => {
  const constraints: Record<string, unknown>[] = selectedLabels.value.map((name) => ({
    labels: { some: { label: { normalizedName: name.toLocaleLowerCase() } } },
  }));
  if (dashboardPresetStaticFilter.value) constraints.push(dashboardPresetStaticFilter.value);
  const value = debouncedSearch.value.trim();
  if (value)
    constraints.push({ OR: [{ number: { contains: value } }, { title: { contains: value, mode: 'insensitive' } }] });
  if (updatedFrom.value)
    constraints.push({ providerUpdatedAt: { gte: new Date(`${updatedFrom.value}T00:00:00.000Z`).toISOString() } });
  if (updatedTo.value)
    constraints.push({ providerUpdatedAt: { lte: new Date(`${updatedTo.value}T23:59:59.999Z`).toISOString() } });
  return constraints.length > 0 ? { AND: constraints } : undefined;
});
const groupFields = computed<DataTableGroupField[]>(() => [
  enumField('state', t('workItems.columns.state'), 'workItems.states'),
  { empty: t('tableGroups.without.author'), label: t('workItems.columns.author'), value: 'authorId' },
  ...commonFields.value,
  ...(props.kind === 'issue'
    ? [{ empty: t('tableGroups.without.milestone'), label: t('workItems.milestone'), value: 'milestone' }]
    : [
        enumField('workflowStatus', t('pullRequests.workflowStatus'), 'workItems.workflowStatuses'),
        { label: t('pullRequests.draft'), value: 'draft' },
        { label: t('pullRequests.targetBranch'), value: 'targetBranch' },
      ]),
  enumField('workItemState', t('tableGroups.approvalStatus'), 'inbox.states', t('tableGroups.notInInbox')),
]);
const table = useDataTable<WorkItemRow>({
  columnDefinition,
  defaultItemsPerPage: 25,
  endpoint,
  groupFields,
  name: endpoint,
  staticFields: ['id', 'repositoryOwner', 'url'],
  staticFilter,
});
const { error: tableError, filtering, initialize, loading, page, refresh, refreshing } = table;
if (initialDashboardPreset) {
  filtering.value = initialDashboardPreset.filtering;
  page.value = 1;
}
usePageErrors([
  { failed: () => Boolean(tableError.value), label: pageTitle, retry: refresh },
  { failed: summaryError, label: () => t('pageErrors.parts.summary'), retry: loadSupportingData },
  { failed: filterOptionsError, label: () => t('pageErrors.parts.filterOptions'), retry: loadSupportingData },
  { failed: repositoryFilterError, label: () => t('pageErrors.parts.repositoryFilter'), retry: loadSupportingData },
]);

const activeDashboardPresetLabel = computed(() => {
  if (activeDashboardPreset.value === 'open') return t(props.kind === 'issue' ? 'issues.open' : 'pullRequests.open');
  if (activeDashboardPreset.value === 'stale') return t('issues.stale');
  if (activeDashboardPreset.value === 'approval-required') return t('pullRequests.approvalRequired');
  return '';
});
const summaryMetrics = computed(() =>
  props.kind === 'issue'
    ? [
        ['issues.open', (summary.value as IssueSummary | null)?.open, 'i-tabler-circle-dot'],
        ['issues.recent', (summary.value as IssueSummary | null)?.recentlyUpdated, 'i-lucide-clock'],
        ['issues.assigned', (summary.value as IssueSummary | null)?.assigned, 'i-lucide-user-check'],
        ['issues.stale', (summary.value as IssueSummary | null)?.stale, 'i-lucide-hourglass'],
      ].map(([label, value, icon]) => ({ icon: String(icon), label: t(String(label)), value: String(value ?? '—') }))
    : [
        ['pullRequests.open', (summary.value as PullRequestSummary | null)?.open, 'i-tabler-git-pull-request'],
        ['pullRequests.drafts', (summary.value as PullRequestSummary | null)?.drafts, 'i-lucide-file-pen'],
        ['pullRequests.failed', (summary.value as PullRequestSummary | null)?.failedWorkflows, 'i-lucide-circle-alert'],
        [
          'pullRequests.approvalRequired',
          (summary.value as PullRequestSummary | null)?.workflowApprovalRequired,
          'i-lucide-shield-alert',
        ],
      ].map(([label, value, icon]) => ({ icon: String(icon), label: t(String(label)), value: String(value ?? '—') })),
);

async function loadSupportingData(): Promise<void> {
  summaryLoading.value = true;
  const [optionsResult, repositoriesResult, summaryResult] = await Promise.allSettled([
    props.kind === 'issue' ? api.issues.filterOptions() : api.pullRequests.filterOptions(),
    loadWorkflowRunRepositoryFilterOptions((page) => api.repositories.list(page).then((response) => response.data)),
    props.kind === 'issue' ? api.issues.summary() : api.pullRequests.summary(),
  ]);
  if (optionsResult.status === 'fulfilled') filterOptions.value = optionsResult.value.data;
  if (repositoriesResult.status === 'fulfilled') repositories.value = repositoriesResult.value;
  if (summaryResult.status === 'fulfilled') summary.value = summaryResult.value.data;
  filterOptionsError.value = optionsResult.status === 'rejected';
  repositoryFilterError.value = repositoriesResult.status === 'rejected';
  summaryError.value = summaryResult.status === 'rejected';
  summaryLoading.value = false;
}
async function refreshAll(): Promise<void> {
  await Promise.all([refresh(), loadSupportingData()]);
}

/** Remove a dashboard preset and its table constraints. */
function clearDashboardPreset(): void {
  activeDashboardPreset.value = null;
  dashboardPresetStaticFilter.value = undefined;
  filtering.value = emptyDashboardFiltering();
  selectedLabels.value = [];
  search.value = '';
  updatedFrom.value = '';
  updatedTo.value = '';
  removeDashboardPresetQuery();
}

/** Stop treating the current table state as a dashboard preset after a manual change. */
function releaseDashboardPreset(): void {
  if (!activeDashboardPreset.value) return;
  activeDashboardPreset.value = null;
  dashboardPresetStaticFilter.value = undefined;
  removeDashboardPresetQuery();
}

/** Remove only the preset parameter while preserving unrelated route query state. */
function removeDashboardPresetQuery(): void {
  const query = { ...route.query };
  delete query.preset;
  void router.replace({ query });
}

watch([filtering, search, selectedLabels, updatedFrom, updatedTo], releaseDashboardPreset, { deep: true });
onMounted(() => Promise.all([initialize(), loadSupportingData()]));
</script>
