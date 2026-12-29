<template>
  <QTablePagination
    v-model:items-per-page="itemsPerPage"
    v-model:loading-mode="mode"
    v-model:page="page"
    class="border-t border-default"
    :grouped="grouped"
    :loaded-items="items.length"
    :loading="loading"
    :total-items="totalItems"
    shortcuts
  >
    <template v-if="grouped" #start>
      <UTooltip :text="expandLabel">
        <UButton
          color="neutral"
          size="sm"
          variant="ghost"
          :aria-label="expandLabel"
          :disabled="!groups.length || loading"
          :icon="allGroupsExpanded ? 'i-lucide-list-chevrons-down-up' : 'i-lucide-list-chevrons-up-down'"
          :loading="expanding"
          @click="toggleAll"
        />
      </UTooltip>
    </template>
    <!-- Groups load their rows in fixed steps while scrolling. -->
    <template v-if="grouped && mode === 'infinite'" #page-size />
    <template #right>
      <span v-if="loadMoreError" class="text-sm text-error" role="alert">
        {{ $t(grouped ? 'querrykit.table.grouping.rootError' : 'querrykit.table.pagination.error') }}
      </span>
      <UButton
        v-if="canLoadMore"
        size="sm"
        variant="ghost"
        :label="$t(`querrykit.table.pagination.${loadMoreError ? 'retry' : 'loadMore'}`)"
        :loading="loading"
        @click="loadMore"
      />
    </template>
  </QTablePagination>
</template>

<script setup lang="ts" generic="TItem extends Record<string, unknown> & { id: string }">
import { computed, ref } from 'vue';

import type { DataTable } from '~/composables/api/data-table';

const { table } = defineProps<{ table: DataTable<TItem> }>();

const { t } = useI18n();
const {
  allGroupsExpanded,
  grouped,
  groups,
  items,
  itemsPerPage,
  loadingMode: mode,
  loading,
  loadMoreError,
  page,
  root,
  totalItems,
} = table;
const expanding = ref(false);
const expandLabel = computed(() =>
  t(`querrykit.table.grouping.${allGroupsExpanded.value ? 'collapseAll' : 'expandAll'}`),
);
const canLoadMore = computed(() => {
  if (loadMoreError.value) return true;
  if (grouped.value) return root.hasMore && groups.value.length > 0;
  return mode.value === 'infinite' && root.hasMore && items.value.length > 0;
});

/** Load further groups or rows, also after a failed attempt. */
function loadMore(): void {
  void (grouped.value ? table.loadMoreGroups() : table.loadMoreItems([]));
}

/** Open or close all groups on every level. */
async function toggleAll(): Promise<void> {
  expanding.value = true;
  try {
    await table.setAllGroupsExpanded(!allGroupsExpanded.value);
  } finally {
    expanding.value = false;
  }
}
</script>
