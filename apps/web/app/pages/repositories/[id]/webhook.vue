<template>
  <div v-if="repository" class="mx-auto w-full max-w-3xl space-y-6">
    <ModulesRepositoriesDetailsWebhookCard
      data-guide="repository-webhook"
      :configuration="configuration"
      :load-error="loadError"
      :loading="loading"
      :repository-id="repository.id"
      :repository-url="repository.url"
      @updated="handleUpdated"
    />
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useRepositoryDetails } from '~/composables/api/repository-details';
import { useGuidePlayer } from '~/composables/app/guides';
import { usePageErrors } from '~/composables/app/page-errors';
import type { RepositoryWebhookConfiguration } from '~/types/api/resources';

definePageMeta({ middleware: 'admin' });

const { t } = useI18n();
const api = useEzRepoApi();
const { checkProgress } = useGuidePlayer();
const { repository } = useRepositoryDetails();
const configuration = ref<RepositoryWebhookConfiguration>();
const loading = ref(true);
const loadError = ref(false);

/** Load the state of the webhook, which never contains the secret. */
async function load(): Promise<void> {
  loading.value = true;
  loadError.value = false;
  try {
    const { data } = await api.repositories.webhookConfigurations();
    configuration.value = data.find(({ repositoryId }) => repositoryId === repository.value?.id);
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

/** Show the new webhook state, and let a guide continue that waits for it. */
function handleUpdated(updated: RepositoryWebhookConfiguration): void {
  configuration.value = updated;
  void checkProgress();
}

usePageErrors([{ failed: loadError, label: () => t('repositories.webhook.title'), retry: load }]);
onMounted(() => void load());
</script>
