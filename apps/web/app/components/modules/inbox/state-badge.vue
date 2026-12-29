<template>
  <UBadge size="sm" variant="subtle" :color="getColor(state)">{{ $t(`inbox.states.${state}`) }}</UBadge>
</template>

<script setup lang="ts">
import { useWorkItemState } from '~/composables/enums/work-item-state';
import type { WorkItemState } from '~/types/api/resources';

defineProps<{ state: WorkItemState }>();
const { getColor } = useWorkItemState();
</script>
