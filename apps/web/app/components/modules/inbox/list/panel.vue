<template>
  <div class="flex min-h-0 flex-col">
    <ModulesInboxListFilters :filters="filters" :summary="summary" @change="emit('change', $event)" />

    <div v-if="selectedIds.size > 0" class="flex shrink-0 items-center gap-2 border-b border-default p-3">
      <span class="mr-auto text-sm" role="status">{{ $t('inbox.selected', { count: selectedIds.size }) }}</span>
      <UButton
        color="neutral"
        size="lg"
        variant="ghost"
        :disabled="rejecting"
        :label="$t('inbox.clearSelection')"
        @click="selectedIds = new Set()"
      />
      <UButton
        color="error"
        icon="i-lucide-x"
        size="lg"
        variant="soft"
        :label="$t('inbox.actions.REJECT')"
        :loading="rejecting"
        @click="rejectSelected"
      />
    </div>

    <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto" data-inbox-list @keydown="moveFocus">
      <UAlert
        v-if="loadError"
        class="m-3 w-auto"
        color="error"
        icon="i-lucide-circle-alert"
        variant="subtle"
        :actions="[{ color: 'neutral', label: $t('inbox.retry'), onClick: () => emit('refresh') }]"
        :title="$t('inbox.loadError')"
      />
      <div v-if="loading && items.length === 0" class="space-y-3 p-3">
        <USkeleton v-for="index in 5" :key="index" class="h-20 w-full" />
      </div>
      <div v-else-if="!loadError && items.length === 0" class="px-6 py-12 text-center">
        <UIcon class="mx-auto size-8 text-muted" name="i-lucide-inbox" />
        <p class="mt-3 font-medium">{{ $t(filtered ? 'inbox.emptyFiltered' : `inbox.empty.${filters.view}`) }}</p>
        <UButton
          v-if="filtered"
          class="mt-3"
          color="neutral"
          size="lg"
          variant="soft"
          :label="$t('inbox.clearFilters')"
          @click="emit('change', { kind: undefined, repositoryId: undefined })"
        />
      </div>
      <ModulesInboxListGroup
        v-for="group in groups"
        :key="group.repositoryId"
        :active-id="activeId"
        :items="group.items"
        :query="query"
        :selected-ids="selectedIds"
        @select="select"
      />
      <div v-if="canLoadMore" class="p-3">
        <UButton
          block
          color="neutral"
          size="lg"
          variant="soft"
          :label="$t('inbox.loadMore')"
          :loading="loading"
          @click="emit('loadMore')"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { WorkItem, WorkItemQuery, WorkItemSummary } from '~/types/api/resources';

const props = defineProps<{
  activeId: string | null;
  canLoadMore: boolean;
  filters: WorkItemQuery;
  items: WorkItem[];
  loadError: boolean;
  loading: boolean;
  /** Filters as they appear in the address. */
  query: Record<string, string>;
  summary: WorkItemSummary | null;
}>();
const emit = defineEmits<{
  change: [changes: Partial<WorkItemQuery>];
  loadMore: [];
  /** Asks the page to load the list again. */
  refresh: [];
}>();

const { t } = useI18n();
const toast = useToast();
const api = useEzRepoApi();
const scroller = useTemplateRef<HTMLElement>('scroller');
const selectedIds = ref<ReadonlySet<string>>(new Set());
const rejecting = ref(false);
const filtered = computed(() => Boolean(props.filters.kind || props.filters.repositoryId));
const rejectableIds = computed(
  () => new Set(props.items.filter(({ decisions }) => decisions.includes('REJECT')).map(({ id }) => id)),
);
const groups = computed(() => {
  const byRepository = new Map<string, WorkItem[]>();
  for (const item of props.items)
    byRepository.set(item.repositoryId, [...(byRepository.get(item.repositoryId) ?? []), item]);
  return [...byRepository].map(([repositoryId, items]) => ({ items, repositoryId }));
});

watch(rejectableIds, (ids) => {
  selectedIds.value = new Set([...selectedIds.value].filter((id) => ids.has(id)));
});

function select(id: string, selected: boolean): void {
  const ids = new Set(selectedIds.value);
  if (selected) ids.add(id);
  else ids.delete(id);
  selectedIds.value = ids;
}

/** Reject the selected items and report those that changed in the meantime. */
async function rejectSelected(): Promise<void> {
  const ids = [...selectedIds.value];
  rejecting.value = true;
  try {
    const { rejectedIds } = (await api.workItems.reject(ids)).data;
    const skipped = ids.length - rejectedIds.length;
    toast.add({
      color: skipped > 0 ? 'warning' : 'success',
      description: skipped > 0 ? t('inbox.rejectSkipped', { count: skipped }) : undefined,
      title: t('inbox.rejected', { count: rejectedIds.length }),
    });
    selectedIds.value = new Set();
  } catch {
    toast.add({ color: 'error', title: t('inbox.decisionError') });
  } finally {
    rejecting.value = false;
    emit('refresh');
  }
}

/** Move between rows with the arrow keys, like in a mail program. */
function moveFocus(event: KeyboardEvent): void {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const rows = [...(scroller.value?.querySelectorAll<HTMLElement>('[data-inbox-row]') ?? [])];
  const index = rows.indexOf(document.activeElement as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  rows[index + (event.key === 'ArrowDown' ? 1 : -1)]?.focus();
}

defineExpose({
  getScrollPosition: (): number => scroller.value?.scrollTop ?? 0,
  /** Restore the position after the details were closed. */
  restore: (position: number, id: string): void => {
    if (!scroller.value) return;
    scroller.value.scrollTop = position;
    scroller.value.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  },
});
</script>
