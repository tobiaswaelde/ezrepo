<template>
  <li
    class="flex border-b border-default"
    data-guide="inbox-row"
    :class="active ? 'bg-primary/10' : 'hover:bg-elevated/50'"
  >
    <label v-if="selectable" class="flex w-11 shrink-0 cursor-pointer justify-center pt-3.5">
      <UCheckbox v-model="selected" :aria-label="$t('inbox.select', { title: item.title })" />
    </label>
    <NuxtLink
      class="min-w-0 flex-1 border-l-2 py-3 pr-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      data-inbox-row
      :aria-current="active ? 'true' : undefined"
      :class="[active ? 'border-primary' : 'border-transparent', selectable ? 'pl-1' : 'pl-3']"
      :data-item-id="item.id"
      :to="to"
    >
      <span class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span class="whitespace-nowrap">{{ $t(`inbox.kinds.${item.kind}`) }} #{{ item.number }}</span>
        <ModulesInboxStateBadge :state="item.state" />
        <UBadge v-if="item.updateRequestId" color="neutral" size="sm" variant="subtle">
          {{ $t('inbox.packageUpdate') }}
        </UBadge>
        <ModulesInboxRelativeTime class="ml-auto whitespace-nowrap" :value="item.stateChangedAt" />
      </span>
      <span class="mt-1 block truncate text-sm font-semibold text-highlighted">{{ item.title }}</span>
      <span v-if="item.excerpt" class="mt-0.5 line-clamp-2 text-sm text-muted wrap-anywhere">{{ item.excerpt }}</span>
    </NuxtLink>
  </li>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

import type { WorkItem } from '~/types/api/resources';

defineProps<{ active: boolean; item: WorkItem; selectable: boolean; to: RouteLocationRaw }>();
const selected = defineModel<boolean>('selected', { required: true });
</script>
