<template>
  <div v-if="infinite || pagination.totalItems > pagination.itemsPerPage" class="flex items-center gap-3 px-4 py-1">
    <p aria-live="polite" class="text-xs text-muted">
      {{
        infinite
          ? $t('querrykit.table.pagination.loaded', {
              count: n(pagination.loadedItems),
              total: n(pagination.totalItems),
            })
          : $t('querrykit.table.pagination.summary', {
              end: n(end),
              start: n(start),
              total: n(pagination.totalItems),
            })
      }}
    </p>
    <UButton
      v-if="infinite && pagination.hasMore && !pagination.error"
      size="xs"
      variant="ghost"
      :label="$t('querrykit.table.pagination.loadMore')"
      :loading="pagination.loading"
      @click="pagination.loadMore"
    />
    <UPagination
      v-else-if="!infinite"
      size="xs"
      :disabled="pagination.loading"
      :items-per-page="pagination.itemsPerPage"
      :page="pagination.page"
      :total="pagination.totalItems"
      @update:page="pagination.setPage"
    />
  </div>
</template>

<script setup lang="ts">
import type { GroupedTablePaginationSlot } from '@querry-kit/nuxt-ui/types';
import { computed } from 'vue';

const { pagination } = defineProps<{ pagination: GroupedTablePaginationSlot }>();

const { n } = useI18n();
const infinite = computed(() => pagination.infinite);
const start = computed(() => (pagination.page - 1) * pagination.itemsPerPage + 1);
const end = computed(() => Math.min(pagination.page * pagination.itemsPerPage, pagination.totalItems));
</script>
