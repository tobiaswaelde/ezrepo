<template>
  <div v-if="decisions.length > 0" class="flex gap-2">
    <UButton
      v-for="kind in ordered"
      :key="kind"
      class="min-h-11 justify-center px-4"
      size="lg"
      :class="{ 'flex-1': compact && kind === ordered.at(-1) }"
      :color="presentation[kind].color"
      :disabled="deciding !== null && deciding !== kind"
      :icon="presentation[kind].icon"
      :label="$t(`inbox.actions.${merges && kind === 'APPROVE' ? 'APPROVE_AND_MERGE' : kind}`)"
      :loading="deciding === kind"
      :variant="presentation[kind].variant"
      @click="emit('decide', kind)"
    />
  </div>
</template>

<script setup lang="ts">
import type { ButtonProps } from '#ui/types';

import type { AvailableWorkItemDecision } from '~/types/api/resources';

const props = defineProps<{
  /** Fills the action bar of a phone, with the primary action on the right. */
  compact?: boolean;
  deciding: AvailableWorkItemDecision | null;
  decisions: AvailableWorkItemDecision[];
  /** Names the merge as the effect of an approval. */
  merges: boolean;
}>();
const emit = defineEmits<{ decide: [kind: AvailableWorkItemDecision] }>();

const presentation: Record<AvailableWorkItemDecision, Pick<ButtonProps, 'color' | 'icon' | 'variant'>> = {
  APPROVE: { color: 'primary', icon: 'i-lucide-check', variant: 'solid' },
  RECONSIDER: { color: 'primary', icon: 'i-lucide-rotate-ccw', variant: 'solid' },
  REJECT: { color: 'neutral', icon: 'i-lucide-x', variant: 'outline' },
  RETRY: { color: 'primary', icon: 'i-lucide-rotate-cw', variant: 'solid' },
  WITHDRAW: { color: 'neutral', icon: 'i-lucide-undo-2', variant: 'outline' },
};
const priority: AvailableWorkItemDecision[] = ['APPROVE', 'RETRY', 'RECONSIDER', 'WITHDRAW', 'REJECT'];
const ordered = computed(() => {
  const decisions = priority.filter((kind) => props.decisions.includes(kind));
  return props.compact ? decisions.reverse() : decisions;
});
</script>
