<template>
  <!-- At the end of the table, so that the rows do not move when the first one is selected. -->
  <div
    class="sticky bottom-0 z-10 flex shrink-0 flex-wrap items-center gap-2 border-t border-default bg-default px-4 py-3 sm:px-6"
  >
    <span class="mr-auto text-sm" role="status">{{ $t('updateRequests.selected', { count }) }}</span>
    <div class="flex gap-2">
      <UButton color="neutral" variant="ghost" :label="$t('updateRequests.clearSelection')" @click="emit('clear')" />
      <UButton icon="i-lucide-check" :label="$t('updateRequests.approveSelected')" @click="emit('approve')" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  /** Number of selected updates, including those on other pages of the table. */
  count: number;
}>();
const emit = defineEmits<{ approve: []; clear: [] }>();
</script>
