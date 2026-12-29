<template>
  <ul class="grid gap-2 sm:grid-cols-2" :aria-label="$t('guides.setup.steps')">
    <li v-for="{ isDone, key } in setupSteps" :key="key" class="flex items-center gap-2 text-sm">
      <UIcon
        class="size-5 shrink-0"
        :class="isDone ? 'text-success' : 'text-dimmed'"
        :name="isDone ? 'i-lucide-circle-check' : 'i-lucide-circle'"
      />
      <span>{{ $t(`guides.setup.conditions.${key}`) }}</span>
      <span class="sr-only">{{ $t(isDone ? 'guides.setup.done' : 'guides.setup.open') }}</span>
    </li>
  </ul>
</template>

<script setup lang="ts">
import { useSetupProgress } from '~/composables/app/setup-progress';

const { setupSteps } = useSetupProgress();
</script>
