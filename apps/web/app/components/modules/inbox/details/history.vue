<template>
  <UCard>
    <template #header>
      <h3 class="font-semibold">{{ $t('inbox.details.history') }}</h3>
    </template>
    <ol class="space-y-3">
      <li v-for="transition in transitions" :key="transition.id" class="flex flex-wrap items-center gap-x-2 text-sm">
        <span v-if="transition.decision">{{ $t(`inbox.decisions.${transition.decision}`) }}</span>
        <span v-else-if="transition.reason">{{ $t(`inbox.reasons.${transition.reason}`) }}</span>
        <ModulesInboxStateBadge :state="transition.toState" />
        <span class="text-muted">
          <template v-if="transition.decision">
            {{ transition.username ?? $t('inbox.details.deletedUser') }}
            <span aria-hidden="true">·</span>
          </template>
          {{ ' ' }}
          <ModulesInboxRelativeTime :value="transition.createdAt" />
        </span>
      </li>
    </ol>
  </UCard>
</template>

<script setup lang="ts">
import type { WorkItemTransition } from '~/types/api/resources';

defineProps<{ transitions: WorkItemTransition[] }>();
</script>
