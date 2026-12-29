<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-list-checks', label: $t('jobs.title') },
    ]"
    :padded="false"
    :title="$t('jobs.title')"
  >
    <template #actions>
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
    </template>

    <div class="space-y-4 border-b border-default p-4 sm:p-6">
      <UCard :ui="{ body: 'p-0 sm:p-0' }">
        <div class="flex flex-col md:flex-row">
          <div class="min-w-0 flex-1 space-y-5 p-5 sm:p-7">
            <div class="flex items-start gap-3">
              <UIcon class="mt-0.5 size-6 shrink-0 text-primary" name="i-lucide-refresh-cw" aria-hidden="true" />
              <div class="min-w-0">
                <h2 class="text-lg font-semibold">{{ $t('jobs.repositorySync') }}</h2>
                <p class="mt-1 text-sm text-muted">{{ $t('jobs.description') }}</p>
              </div>
            </div>

            <div
              class="grid grid-cols-2 overflow-hidden rounded-lg sm:grid-cols-5"
              data-guide="jobs-summary"
              :aria-label="$t('jobs.summary')"
            >
              <div v-for="metric in summaryMetrics" :key="metric.key" class="bg-elevated px-4 py-3">
                <p class="text-xs uppercase tracking-wide text-muted">{{ metric.label }}</p>
                <p class="mt-1 text-2xl font-semibold tabular-nums">{{ metric.value }}</p>
              </div>
            </div>
          </div>

          <div v-if="isAdmin" class="flex border-t border-default md:w-36 md:border-l md:border-t-0">
            <UButton
              block
              class="min-h-24 rounded-none"
              data-guide="jobs-start"
              icon="i-lucide-play"
              size="lg"
              :disabled="!summary || summary.idle + summary.failed + summary.warning === 0"
              :label="$t('jobs.runAll')"
              :loading="isPending('all')"
              @click="startAll"
            />
          </div>
        </div>
      </UCard>
    </div>

    <CommonDataTable
      flexible-column="repositoryName"
      :empty="$t('jobs.empty')"
      :label="$t('jobs.title')"
      :table="table"
    >
      <template #repositoryName-cell="{ item }">
        <p class="font-medium">{{ item.repositoryOwner }}/{{ item.repositoryName }}</p>
      </template>
      <template #providerName-cell="{ item }">
        <div>
          <p>{{ item.providerName }}</p>
          <p class="text-xs text-muted">{{ item.providerType }}</p>
        </div>
      </template>
      <template #status-cell="{ item }">
        <UBadge variant="subtle" :color="statusColor(item.status)">
          {{ $t(`jobs.status.${item.status}`) }}
        </UBadge>
      </template>
      <template #scopes-cell="{ item }">
        <div class="flex flex-wrap gap-1">
          <UBadge v-for="scope in item.scopes" :key="scope" color="neutral" variant="outline">
            {{ $t(`jobs.scopes.${scope}`) }}
          </UBadge>
        </div>
      </template>
      <template #progressPhase-cell="{ item }">
        <div v-if="item.status === 'RUNNING'" class="min-w-40 space-y-1.5">
          <p class="text-xs text-muted">{{ progressLabel(item) }}</p>
          <UProgress
            v-if="item.progressTotal !== null && item.progressTotal > 0"
            size="xs"
            :aria-label="progressLabel(item)"
            :max="item.progressTotal"
            :model-value="item.progressCurrent ?? 0"
          />
          <UProgress v-else size="xs" :aria-label="progressLabel(item)" />
        </div>
        <span v-else class="text-sm text-muted">—</span>
      </template>
      <template #attempt-cell="{ item }">
        <span class="tabular-nums">{{ item.attempt }}</span>
      </template>
      <template #requestedAt-cell="{ item }">
        <span class="whitespace-nowrap text-xs text-muted">{{ formatTimestamp(item.requestedAt) }}</span>
      </template>
      <template #runAfter-cell="{ item }">
        <span class="whitespace-nowrap text-xs text-muted">{{ formatTimestamp(item.runAfter) }}</span>
      </template>
      <template #startedAt-cell="{ item }">
        <span class="whitespace-nowrap text-xs text-muted">{{ formatTimestamp(item.startedAt) }}</span>
      </template>
      <template #lastError-cell="{ item }">
        <p v-if="item.status === 'WARNING'" class="max-w-72 whitespace-normal text-xs text-warning">
          {{
            $t('jobs.warningKinds', {
              kinds: item.warningKinds.map((kind) => $t(`securityAlerts.kindTitles.${kind}`)).join(', '),
            })
          }}
        </p>
        <p v-else-if="item.lastError" class="max-w-72 whitespace-normal text-xs text-error">
          {{ $t(`jobs.errors.${syncErrorKind(item.lastError)}`) }}
        </p>
        <span v-else class="text-sm text-muted">—</span>
      </template>
      <template v-if="isAdmin" #actions-cell="{ item }">
        <div class="flex justify-end">
          <UButton
            color="neutral"
            variant="soft"
            :aria-label="startLabel(item)"
            :disabled="['PENDING', 'RUNNING'].includes(item.status)"
            :icon="['FAILED', 'WARNING'].includes(item.status) ? 'i-lucide-rotate-ccw' : 'i-lucide-play'"
            :label="startLabel(item)"
            :loading="isPending(item.id)"
            @click="start(item)"
          />
        </div>
      </template>
    </CommonDataTable>
  </LayoutPage>
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';

import { useDataTable, type DataTableGroupField, type DataTableRow } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useProviderType } from '~/composables/enums/provider-type';
import { useDateTime } from '~/composables/use-date-time';
import { usePendingActions } from '~/composables/use-pending-actions';
import { useAuthStore } from '~/store/auth';
import type {
  ProviderType,
  RepositorySyncJob,
  RepositorySyncJobStatus,
  RepositorySyncJobSummary,
} from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';
import { syncErrorKind } from '~/util/sync-error';

type JobRow = DataTableRow<'jobs/repository-sync'>;

const refreshIntervalMs = 5_000;
const { t } = useI18n();
const api = useEzRepoApi();
const auth = useAuthStore();
const { formatDateTime } = useDateTime();
const { enumField } = useTableGroups();
const { getLabel: getProviderTypeLabel } = useProviderType();
const { isPending, run: runPendingAction } = usePendingActions();
const isAdmin = computed(() => auth.user?.role === 'SYSTEM_ADMIN');
const summary = ref<RepositorySyncJobSummary | null>(null);
const summaryError = ref(false);
let unmounted = false;
let refreshTimer: ReturnType<typeof setInterval> | undefined;

const columnDefinition = computed<ColumnDefinition<JobRow>[]>(() => [
  { accessorKey: 'repositoryName', header: t('jobs.columns.repository'), id: 'repositoryName', width: 240 },
  { accessorKey: 'providerName', header: t('jobs.columns.provider'), id: 'providerName' },
  { accessorKey: 'status', header: t('jobs.columns.status'), id: 'status', width: 120 },
  { accessorKey: 'scopes', header: t('jobs.columns.scopes'), id: 'scopes', width: 260 },
  { accessorKey: 'progressPhase', header: t('jobs.columns.progress'), id: 'progressPhase', width: 220 },
  { accessorKey: 'attempt', header: t('jobs.columns.attempt'), id: 'attempt', width: 100 },
  { accessorKey: 'requestedAt', header: t('jobs.columns.requestedAt'), id: 'requestedAt', width: 180 },
  { accessorKey: 'runAfter', header: t('jobs.columns.runAfter'), id: 'runAfter', width: 180 },
  { accessorKey: 'startedAt', header: t('jobs.columns.startedAt'), id: 'startedAt', width: 180 },
  { accessorKey: 'lastError', header: t('jobs.columns.error'), id: 'lastError', width: 280 },
  ...(isAdmin.value ? [{ enableHiding: false, header: t('jobs.columns.actions'), id: 'actions', width: 160 }] : []),
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('jobs.columns.repository'), value: 'name' },
  { label: t('jobs.columns.provider'), value: 'providerAccount.displayName' },
  { label: t('jobs.columns.status'), value: 'syncRequest.status' },
  { label: t('jobs.columns.attempt'), value: 'syncRequest.attempt' },
  { label: t('jobs.columns.requestedAt'), value: 'syncRequest.requestedAt' },
  { label: t('jobs.columns.runAfter'), value: 'syncRequest.runAfter' },
  { label: t('jobs.columns.startedAt'), value: 'syncRequest.startedAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('jobs.columns.status'),
    type: FilterFieldType.Enum,
    value: 'syncRequest.status',
    values: ['PENDING', 'RUNNING', 'FAILED', 'WARNING'].map((status) => ({
      label: t(`jobs.status.${status}`),
      value: status,
    })),
  },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  enumField('status', t('jobs.columns.status'), 'jobs.status', t('tableGroups.without.job')),
  enumField('progressPhase', t('jobs.columns.phase'), 'jobs.phases'),
  { label: t('jobs.columns.provider'), value: 'providerAccountId' },
  {
    format: (value) => getProviderTypeLabel(value as ProviderType),
    label: t('providers.columns.type'),
    value: 'providerType',
  },
]);
const table = useDataTable<JobRow>({
  columnDefinition,
  endpoint: 'jobs/repository-sync',
  groupFields,
  name: 'jobs',
  staticFields: ['id', 'progressCurrent', 'progressTotal', 'providerType', 'repositoryOwner', 'warningKinds'],
});
const { error, initialize, reload } = table;
const summaryMetrics = computed(() => [
  { key: 'running', label: t('jobs.status.RUNNING'), value: summary.value?.running ?? 0 },
  { key: 'waiting', label: t('jobs.waiting'), value: summary.value?.pending ?? 0 },
  { key: 'failed', label: t('jobs.status.FAILED'), value: summary.value?.failed ?? 0 },
  { key: 'warning', label: t('jobs.status.WARNING'), value: summary.value?.warning ?? 0 },
  { key: 'idle', label: t('jobs.status.IDLE'), value: summary.value?.idle ?? 0 },
]);

definePageMeta({ fullWidth: true });
useHead({ title: computed(() => t('jobs.title')) });

/** Load the counts above the table. */
async function loadSummary(): Promise<void> {
  try {
    summary.value = (await api.jobs.summary()).data;
    summaryError.value = false;
  } catch {
    summaryError.value = true;
  }
}

/** Read the table and its counts again without moving the view. */
async function load(): Promise<void> {
  await Promise.all([reload(), loadSummary()]);
}

/** Queue every currently idle or failed repository synchronization. */
async function startAll(): Promise<void> {
  await runPendingAction('all', async () => {
    await api.jobs.startAll();
    await load();
  });
}

/** Queue one idle or failed repository synchronization. */
async function start(job: RepositorySyncJob): Promise<void> {
  await runPendingAction(job.id, async () => {
    await api.jobs.start(job.id);
    await load();
  });
}

/** Return the localized action label for one repository job. */
function startLabel(job: RepositorySyncJob): string {
  return t(['FAILED', 'WARNING'].includes(job.status) ? 'jobs.retry' : 'jobs.run');
}

/** Map job states to semantic badge colors. */
function statusColor(status: RepositorySyncJobStatus): 'neutral' | 'info' | 'success' | 'error' | 'warning' {
  if (status === 'RUNNING') return 'success';
  if (status === 'PENDING') return 'info';
  if (status === 'FAILED') return 'error';
  if (status === 'WARNING') return 'warning';
  return 'neutral';
}

/** Describe the active synchronization phase and any determinate item count. */
function progressLabel(job: RepositorySyncJob): string {
  const phase = job.progressPhase ? t(`jobs.phases.${job.progressPhase}`) : t('jobs.phases.LOADING_REPOSITORY');
  if (job.progressCurrent === null || job.progressTotal === null) return phase;
  return t('jobs.progressCount', { current: job.progressCurrent, phase, total: job.progressTotal });
}

/** Format an optional persisted job timestamp. */
function formatTimestamp(value: string | null): string {
  return value ? formatDateTime(value) : '—';
}

usePageErrors([
  {
    failed: () => Boolean(error.value) || summaryError.value,
    label: () => t('jobs.title'),
    retry: () => Promise.all([table.refresh(), loadSummary()]),
  },
]);
onMounted(async () => {
  await Promise.all([initialize(), loadSummary()]);
  if (!unmounted) refreshTimer = setInterval(() => void load(), refreshIntervalMs);
});
onBeforeUnmount(() => {
  unmounted = true;
  if (refreshTimer) clearInterval(refreshTimer);
});
</script>
