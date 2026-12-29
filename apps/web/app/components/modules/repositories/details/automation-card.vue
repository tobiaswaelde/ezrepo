<template>
  <UCard :ui="{ body: 'space-y-4' }">
    <template #header>
      <h3 class="font-semibold">{{ $t('repositoryDetails.automation.title') }}</h3>
      <p class="text-sm text-muted">{{ $t('repositoryDetails.automation.description') }}</p>
    </template>
    <UAlert
      v-if="saveError"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('repositoryDetails.automation.error')"
    />
    <USwitch
      :description="$t('repositoryDetails.automation.labelsDescription')"
      :label="$t('repositoryDetails.automation.labels')"
      :loading="saving"
      :model-value="repository.labelsEnabledAt !== null"
      @update:model-value="saveLabels"
    />
  </UCard>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { Repository } from '~/types/api/resources';

const props = defineProps<{ repository: Repository }>();
const emit = defineEmits<{ updated: [repository: Repository] }>();

const api = useEzRepoApi();
const saving = ref(false);
const saveError = ref(false);

/** Let the runner mirror later status changes as labels, or stop it. */
async function saveLabels(labelsEnabled: boolean): Promise<void> {
  saving.value = true;
  saveError.value = false;
  try {
    const { labelsEnabledAt } = (await api.repositories.update(props.repository.id, { labelsEnabled })).data;
    emit('updated', { ...props.repository, labelsEnabledAt });
  } catch {
    saveError.value = true;
  } finally {
    saving.value = false;
  }
}
</script>
