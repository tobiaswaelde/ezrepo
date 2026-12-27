<template>
  <UCard :ui="{ body: 'p-0 sm:p-0' }">
    <template #header>
      <h2 class="font-semibold">{{ $t('updateRequests.changes') }}</h2>
    </template>
    <ul class="divide-y divide-default" :aria-label="$t('updateRequests.changes')">
      <li
        v-for="item in items"
        :key="item.id"
        class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3 sm:px-6"
      >
        <div class="min-w-0">
          <p class="font-medium wrap-anywhere">{{ item.packageName }}</p>
          <p class="font-mono text-xs text-muted wrap-anywhere">{{ item.manifest }}</p>
        </div>
        <div class="flex items-center gap-3">
          <span class="font-mono text-xs">{{ item.fromVersion }} → {{ item.toVersion }}</span>
          <UBadge variant="subtle" :color="item.updateType === 'MAJOR' ? 'warning' : 'neutral'">
            {{ $t(`packageUpdates.types.${item.updateType}`) }}
          </UBadge>
        </div>
      </li>
    </ul>
  </UCard>
</template>

<script setup lang="ts">
import type { UpdateRequestItem } from '~/types/api/resources';

defineProps<{ items: UpdateRequestItem[] }>();
</script>
