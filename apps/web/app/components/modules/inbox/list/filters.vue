<template>
  <div class="shrink-0 border-b border-default">
    <UTabs
      class="px-3 pt-3"
      data-guide="inbox-views"
      variant="pill"
      :content="false"
      :items="tabs"
      :model-value="filters.view"
      :ui="{
        indicator: 'bg-primary/10 shadow-none ring-1 ring-inset ring-primary',
        list: 'grid grid-cols-3',
        trigger: 'min-h-14 px-1 data-[state=active]:text-primary focus-visible:outline-2 focus-visible:outline-primary',
      }"
      @update:model-value="emit('change', { view: $event as WorkItemView })"
    >
      <template #default="{ item }">
        <span class="flex flex-col items-center">
          <span class="max-w-full truncate">{{ item.label }}</span>
          <span class="text-xs tabular-nums">{{ item.count ?? '–' }}</span>
        </span>
      </template>
    </UTabs>
    <div class="grid grid-cols-2 gap-2 p-3" data-guide="inbox-filters">
      <USelect
        size="lg"
        :aria-label="$t('inbox.filters.type')"
        :items="kinds"
        :model-value="filters.kind ?? all"
        @update:model-value="emit('change', { kind: $event === all ? undefined : ($event as WorkItemKind) })"
      />
      <USelect
        size="lg"
        :aria-label="$t('workItems.repository')"
        :items="[{ label: $t('inbox.filters.allRepositories'), value: all }, ...repositories]"
        :model-value="filters.repositoryId ?? all"
        @update:model-value="emit('change', { repositoryId: $event === all ? undefined : $event })"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { WorkItemKind, WorkItemQuery, WorkItemSummary, WorkItemView } from '~/types/api/resources';
import { workItemViews } from '~/util/inbox-filters';
import { loadWorkflowRunRepositoryFilterOptions } from '~/utils/workflow-run-filtering';

const props = defineProps<{ filters: WorkItemQuery; summary: WorkItemSummary | null }>();
const emit = defineEmits<{ change: [changes: Partial<WorkItemQuery>] }>();

/** Selects do not support empty values. */
const all = 'ALL';
const { t } = useI18n();
const api = useEzRepoApi();
const repositories = ref<Array<{ label: string; value: string }>>([]);
const tabs = computed(() => {
  const counts: Record<WorkItemView, number | undefined> = {
    FINISHED: props.summary?.finished,
    IN_PROGRESS: props.summary?.inProgress,
    NEEDS_DECISION: props.summary?.needsDecision,
  };
  return workItemViews.map((view) => ({
    count: counts[view],
    label: t(`inbox.views.${view}`),
    value: view,
  }));
});
const kinds = computed(() => [
  { label: t('inbox.filters.allTypes'), value: all },
  { label: t('issues.title'), value: 'ISSUE' },
  { label: t('pullRequests.title'), value: 'PULL_REQUEST' },
]);

onMounted(async () => {
  try {
    repositories.value = await loadWorkflowRunRepositoryFilterOptions((page) =>
      api.repositories.list(page).then((response) => response.data),
    );
  } catch {
    // The list stays usable without this filter.
    repositories.value = [];
  }
});
</script>
