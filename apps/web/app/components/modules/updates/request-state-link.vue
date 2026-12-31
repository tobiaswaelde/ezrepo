<template>
  <UButton
    size="sm"
    variant="soft"
    :aria-label="`${$t(`updateRequests.states.${state}`)}, ${$t('updateRequests.inProgress')}`"
    :color="getColor(state)"
    :icon="getIcon(state)"
    :label="$t(`updateRequests.states.${state}`)"
    :to="`/updates/${requestId}`"
    :ui="{ leadingIcon: isWorking(state) ? 'motion-safe:animate-spin' : '' }"
  />
</template>

<script setup lang="ts">
import { useUpdateRequestState } from '~/composables/enums/update-request-state';
import type { UpdateRequestState } from '~/types/api/resources';

defineProps<{
  /** Request that applies the update. */
  requestId: string;
  state: UpdateRequestState;
}>();
const { getColor, getIcon, isWorking } = useUpdateRequestState();
</script>
