<template>
  <LayoutPage
    full-width
    :breadcrumbs="[{ icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard') }]"
    :description="$t('dashboard.description')"
    :title="$t('dashboard.title')"
  >
    <template #actions>
      <div class="flex items-center gap-2">
        <USelect
          v-model="range"
          class="w-40"
          data-guide="dashboard-period"
          :disabled="isHistoricalLoading"
          :items="rangeOptions"
          :loading="isHistoricalLoading"
          :aria-label="$t('dashboard.period')"
          @update:model-value="loadHistoricalDashboard"
        />
        <UButton
          color="neutral"
          icon="i-lucide-refresh-cw"
          variant="soft"
          :label="$t('dashboard.refresh')"
          :loading="isLoading"
          @click="loadDashboard"
        />
      </div>
    </template>

    <ModulesDashboardSummaryCards
      data-guide="dashboard-summary"
      :failing-workflow-count="failures?.length ?? null"
      :loading="isLoading"
      :summary="summary"
    />
    <ModulesWorkItemsSummaryCards :loading="isCurrentLoading" :metrics="workMetrics" :title="$t('workItems.summary')" />
    <UCard v-if="summary?.securityAlerts">
      <template #header>
        <div class="flex items-center justify-between gap-4">
          <h2 class="font-semibold">{{ $t('securityAlerts.openSummary') }}</h2>
          <UButton
            color="neutral"
            trailing-icon="i-lucide-arrow-right"
            variant="ghost"
            to="/alerts/dependencies"
            :label="$t('repositoryDetails.viewAll')"
          />
        </div>
      </template>
      <div class="grid gap-3 sm:grid-cols-3">
        <div v-for="metric in securityAlertMetrics" :key="metric.kind" class="rounded-lg bg-elevated p-4">
          <p class="text-xs uppercase tracking-wide text-muted">{{ metric.label }}</p>
          <p class="mt-1 text-2xl font-semibold tabular-nums">{{ metric.value }}</p>
        </div>
      </div>
    </UCard>

    <div class="grid gap-6 xl:grid-cols-5">
      <UCard class="xl:col-span-3">
        <template #header>
          <div>
            <h2 class="font-semibold">{{ $t('dashboard.trend') }}</h2>
            <p class="mt-1 text-xs text-muted">{{ $t('dashboard.trendDescription') }}</p>
          </div>
        </template>
        <TrendChart :buckets="trend" :failed="errors.trend" :loading="isHistoricalLoading" />
      </UCard>
      <ModulesDashboardStatusDistribution
        class="xl:col-span-2"
        :failed="errors.summary"
        :loading="isHistoricalLoading"
        :summary="summary"
      />
    </div>

    <ModulesDashboardLatestRuns :failed="errors.latestRuns" :loading="isCurrentLoading" :runs="latestRuns" />
  </LayoutPage>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';

import TrendChart from '~/components/modules/dashboard/trend-chart.vue';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import type {
  DashboardPeriodQuery,
  DashboardSummary,
  DashboardWorkflowRun,
  IssueSummary,
  PullRequestSummary,
  WorkflowRunTrendBucket,
} from '~/types/api/resources';

definePageMeta({ fullWidth: true });

const { t } = useI18n();
const api = useEzRepoApi();
const failures = ref<DashboardWorkflowRun[] | null>(null);
const latestRuns = ref<DashboardWorkflowRun[]>([]);
const summary = ref<DashboardSummary | null>(null);
const issueSummary = ref<IssueSummary | null>(null);
const pullRequestSummary = ref<PullRequestSummary | null>(null);
const trend = ref<WorkflowRunTrendBucket[]>([]);
const isCurrentLoading = ref(true);
const isHistoricalLoading = ref(true);
const errors = reactive({
  failures: false,
  issues: false,
  latestRuns: false,
  pullRequests: false,
  summary: false,
  trend: false,
});
const range = ref<'7d' | '30d' | '90d'>('30d');
let historicalRequestId = 0;

useHead({ title: computed(() => t('dashboard.title')) });

const isLoading = computed(() => isCurrentLoading.value || isHistoricalLoading.value);
const rangeOptions = computed(() => [
  { label: t('dashboard.last7Days'), value: '7d' },
  { label: t('dashboard.last30Days'), value: '30d' },
  { label: t('dashboard.last90Days'), value: '90d' },
]);
const workMetrics = computed(() => [
  {
    icon: 'i-tabler-circle-dot',
    label: t('issues.open'),
    to: '/issues?preset=open',
    value: String(issueSummary.value?.open ?? '—'),
  },
  {
    icon: 'i-lucide-hourglass',
    label: t('issues.stale'),
    to: '/issues?preset=stale',
    value: String(issueSummary.value?.stale ?? '—'),
  },
  {
    icon: 'i-tabler-git-pull-request',
    label: t('pullRequests.open'),
    to: '/pull-requests?preset=open',
    value: String(pullRequestSummary.value?.open ?? '—'),
  },
  {
    icon: 'i-lucide-shield-alert',
    label: t('pullRequests.approvalRequired'),
    to: '/pull-requests?preset=approval-required',
    value: String(pullRequestSummary.value?.workflowApprovalRequired ?? '—'),
  },
]);
const securityAlertMetrics = computed(() => [
  {
    kind: 'DEPENDENCY',
    label: t('securityAlerts.dependencies'),
    value: summary.value?.securityAlerts?.dependency ?? 0,
  },
  { kind: 'CODE', label: t('securityAlerts.code'), value: summary.value?.securityAlerts?.code ?? 0 },
  { kind: 'SECRET', label: t('securityAlerts.secrets'), value: summary.value?.securityAlerts?.secret ?? 0 },
]);

usePageErrors([
  { failed: () => errors.summary, label: () => t('dashboard.summary'), retry: loadHistoricalDashboard },
  { failed: () => errors.failures, label: () => t('dashboard.failingWorkflows'), retry: loadCurrentDashboard },
  { failed: () => errors.issues, label: () => t('issues.title'), retry: loadCurrentDashboard },
  { failed: () => errors.pullRequests, label: () => t('pullRequests.title'), retry: loadCurrentDashboard },
  { failed: () => errors.trend, label: () => t('dashboard.trend'), retry: loadHistoricalDashboard },
  { failed: () => errors.latestRuns, label: () => t('dashboard.latestRuns'), retry: loadCurrentDashboard },
]);

/** Fetch current and period-based dashboard resources visible to the current user. */
async function loadDashboard(): Promise<void> {
  await Promise.all([loadCurrentDashboard(), loadHistoricalDashboard()]);
}

/** Fetch current failed workflows and the latest visible runs independently. */
async function loadCurrentDashboard(): Promise<void> {
  isCurrentLoading.value = true;
  const [failureResult, latestResult, issueResult, pullRequestResult] = await Promise.allSettled([
    api.dashboard.getFailures(),
    api.dashboard.getLatestRuns(),
    api.issues.summary(),
    api.pullRequests.summary(),
  ]);
  errors.failures = failureResult.status === 'rejected';
  errors.latestRuns = latestResult.status === 'rejected';
  errors.issues = issueResult.status === 'rejected';
  errors.pullRequests = pullRequestResult.status === 'rejected';
  if (failureResult.status === 'fulfilled') failures.value = failureResult.value.data;
  if (latestResult.status === 'fulfilled') latestRuns.value = latestResult.value.data;
  if (issueResult.status === 'fulfilled') issueSummary.value = issueResult.value.data;
  if (pullRequestResult.status === 'fulfilled') pullRequestSummary.value = pullRequestResult.value.data;
  isCurrentLoading.value = false;
}

/** Fetch every historical widget for the selected period and discard stale responses. */
async function loadHistoricalDashboard(): Promise<void> {
  const requestId = ++historicalRequestId;
  isHistoricalLoading.value = true;
  const days = Number(range.value.replace('d', ''));
  const query = createPeriodQuery(days);
  const [summaryResult, trendResult] = await Promise.allSettled([
    api.dashboard.getSummary(query),
    api.dashboard.getTrend({
      ...query,
      bucket: days <= 7 ? 'hour' : days <= 30 ? 'day' : 'week',
    }),
  ]);
  if (requestId !== historicalRequestId) return;

  errors.summary = summaryResult.status === 'rejected';
  errors.trend = trendResult.status === 'rejected';
  if (summaryResult.status === 'fulfilled') summary.value = summaryResult.value.data;
  if (trendResult.status === 'fulfilled') trend.value = trendResult.value.data;
  isHistoricalLoading.value = false;
}

/** Build one inclusive UTC query ending at the current browser time. */
function createPeriodQuery(days: number): DashboardPeriodQuery {
  const to = new Date();
  const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1_000);
  return { from: from.toISOString(), to: to.toISOString() };
}

onMounted(() => void loadDashboard());
</script>
