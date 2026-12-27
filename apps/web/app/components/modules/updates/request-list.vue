<template>
  <UCard v-if="requests.length > 0 || error" :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <h2 class="font-semibold">{{ $t('updateRequests.listTitle') }}</h2>
      <p class="text-sm text-muted">{{ $t('updateRequests.listDescription') }}</p>
    </template>
    <UAlert
      v-if="error"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('updateRequests.listError')"
    />
    <ul v-else class="divide-y divide-default" :aria-label="$t('updateRequests.listTitle')">
      <li v-for="request in requests" :key="request.id">
        <NuxtLink
          class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 hover:bg-elevated/50 sm:px-6"
          :to="`/updates/${request.id}`"
        >
          <span class="min-w-0">
            <span class="block font-medium wrap-anywhere">
              {{ updateRequestTitle(request, (count) => $t('updateRequests.bundleName', { count })) }}
            </span>
            <span class="block text-xs text-muted">
              {{ request.repositoryOwner }}/{{ request.repositoryName }} · {{ formatDateTime(request.stateChangedAt) }}
            </span>
          </span>
          <UBadge variant="subtle" :color="getColor(request.state)">
            {{ $t(`updateRequests.states.${request.state}`) }}
          </UBadge>
        </NuxtLink>
      </li>
    </ul>
  </UCard>
</template>

<script setup lang="ts">
import { useUpdateRequestState } from '~/composables/enums/update-request-state';
import { useDateTime } from '~/composables/use-date-time';
import type { UpdateRequest } from '~/types/api/resources';
import { updateRequestTitle } from '~/util/update-request-title';

defineProps<{
  /** Whether loading the requests failed. */
  error: boolean;
  /** Latest approvals, newest first. */
  requests: UpdateRequest[];
}>();
const { formatDateTime } = useDateTime();
const { getColor } = useUpdateRequestState();
</script>
