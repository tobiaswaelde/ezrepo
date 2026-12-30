<template>
  <div class="space-y-6" data-unavailable>
    <div class="space-y-1" role="alert">
      <h1 class="text-xl font-semibold">{{ t('unavailable.title') }}</h1>
      <p class="text-sm text-muted">{{ t('unavailable.description') }}</p>
    </div>
    <UButton block icon="i-lucide-refresh-cw" :label="t('unavailable.retry')" :loading="retrying" @click="retry" />
  </div>
</template>

<script setup lang="ts">
const { t } = useI18n();
const router = useRouter();
const retrying = ref(false);

/** Repeat the navigation to the same address, so that the session and all access rules are checked again. */
async function retry(): Promise<void> {
  if (retrying.value) return;
  retrying.value = true;
  try {
    const { hash, path, query } = router.currentRoute.value;
    await router.replace({ force: true, hash, path, query });
  } finally {
    retrying.value = false;
  }
}

useHead({ title: () => t('unavailable.title') });
</script>
