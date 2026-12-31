<template>
  <div
    class="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-default bg-elevated px-4 py-3 sm:px-6"
    role="region"
    :aria-label="$t('updateRequests.selection')"
  >
    <p class="text-sm font-medium" aria-live="polite">{{ $t('updateRequests.selected', { count }) }}</p>
    <div class="flex flex-wrap gap-2">
      <UButton color="neutral" variant="ghost" :label="$t('updateRequests.clearSelection')" @click="emit('clear')" />
      <UButton icon="i-lucide-check" :label="$t('updateRequests.approveSelection')" @click="emit('approve')" />
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{
  /** Number of selected updates, including those that are not shown. */
  count: number;
}>();
const emit = defineEmits<{ approve: []; clear: [] }>();
</script>
