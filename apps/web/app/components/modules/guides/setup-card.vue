<template>
  <UCard data-setup-card :ui="{ body: 'space-y-5' }">
    <template #header>
      <h2 class="font-semibold">{{ $t('guides.setup.title') }}</h2>
      <p class="text-sm text-muted">{{ $t('guides.setup.description') }}</p>
    </template>
    <div v-if="loading" class="space-y-3">
      <USkeleton class="h-5 w-full" />
      <USkeleton class="h-5 w-full" />
    </div>
    <p v-else-if="failed" class="text-sm text-muted">{{ $t('pageErrors.unavailable') }}</p>
    <ModulesGuidesSetupProgressList v-else />
    <UButton
      icon="i-lucide-circle-play"
      variant="soft"
      :label="$t(finishedSteps > 0 ? 'guides.setup.continue' : 'guides.setup.start')"
      :loading="starting"
      @click="start"
    />
  </UCard>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { useSetupGuide } from '~/composables/app/guides';
import { useSetupProgress } from '~/composables/app/setup-progress';

const { failed, finishedSteps, refresh } = useSetupProgress();
const { startSetup } = useSetupGuide();
const loading = ref(true);
const starting = ref(false);

/** Play the setup guide from its first open step. */
async function start(): Promise<void> {
  starting.value = true;
  await startSetup();
  starting.value = false;
}

onMounted(async () => {
  await refresh();
  loading.value = false;
});
</script>
