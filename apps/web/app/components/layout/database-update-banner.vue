<template>
  <UAlert
    v-if="isDatabaseOutdated"
    color="error"
    data-database-update-banner
    icon="i-lucide-database-zap"
    role="alert"
    variant="subtle"
    :description="t(isAdmin ? 'databaseUpdate.administratorDescription' : 'databaseUpdate.description')"
    :title="t('databaseUpdate.title')"
  >
    <template #actions>
      <UButton
        color="error"
        size="xs"
        variant="soft"
        :label="t('databaseUpdate.retry')"
        :loading="checking"
        @click="check"
      />
      <UButton
        v-if="isAdmin"
        color="neutral"
        icon="i-lucide-external-link"
        rel="noopener"
        size="xs"
        target="_blank"
        variant="soft"
        :label="t('databaseUpdate.documentation')"
        :to="docsUrl('databaseUpdate')"
      />
    </template>
  </UAlert>
</template>

<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { isDatabaseOutdated, setDatabaseOutdated } from '~/composables/app/database-schema';
import { useAuthStore } from '~/store/auth';
import { docsUrl } from '~/util/docs-links';

const recheckIntervalMs = 15_000;
const { t } = useI18n();
const api = useEzRepoApi();
const auth = useAuthStore();
const checking = ref(false);
const isAdmin = computed(() => auth.user?.role === 'SYSTEM_ADMIN');

/** Read the state from the health endpoint and load the page again after the database was updated. */
async function check(): Promise<void> {
  if (checking.value) return;
  checking.value = true;
  try {
    const wasOutdated = isDatabaseOutdated.value;
    const { schema } = (await api.health()).data;
    if (wasOutdated && schema !== 'outdated') return window.location.reload();
    if (schema === 'outdated') setDatabaseOutdated(true);
  } catch {
    // Without an answer the last known state stays visible.
  } finally {
    checking.value = false;
  }
}

useIntervalFn(() => {
  if (isDatabaseOutdated.value) void check();
}, recheckIntervalMs);

onMounted(() => void check());
</script>
