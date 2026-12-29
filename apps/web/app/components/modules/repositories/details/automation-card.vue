<template>
  <UCard :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex items-start justify-between gap-3">
        <div>
          <h3 class="font-semibold">{{ $t('repositoryDetails.automation.title') }}</h3>
          <p class="text-sm text-muted">{{ $t('repositoryDetails.automation.description') }}</p>
        </div>
        <CommonDocsLink area="automation" />
      </div>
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
      :disabled="saving !== null"
      :label="$t('repositoryDetails.automation.labels')"
      :loading="saving === 'labelsEnabled'"
      :model-value="repository.labelsEnabledAt !== null"
      @update:model-value="save('labelsEnabled', $event)"
    />
    <USwitch
      :description="$t('repositoryDetails.automation.mergesDescription')"
      :disabled="saving !== null"
      :label="$t('repositoryDetails.automation.merges')"
      :loading="saving === 'mergesEnabled'"
      :model-value="repository.mergesEnabledAt !== null"
      @update:model-value="save('mergesEnabled', $event)"
    />
  </UCard>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { Repository } from '~/types/api/resources';

const props = defineProps<{ repository: Repository }>();
const emit = defineEmits<{ updated: [repository: Repository] }>();

type Automation = 'labelsEnabled' | 'mergesEnabled';

const api = useEzRepoApi();
const saving = ref<Automation | null>(null);
const saveError = ref(false);

/** Let the runner act on later decisions and status changes, or stop it. */
async function save(automation: Automation, enabled: boolean): Promise<void> {
  saving.value = automation;
  saveError.value = false;
  try {
    const { data } = await api.repositories.update(props.repository.id, { [automation]: enabled });
    const { labelsEnabledAt, mergesEnabledAt } = data;
    emit('updated', { ...props.repository, labelsEnabledAt, mergesEnabledAt });
  } catch {
    saveError.value = true;
  } finally {
    saving.value = null;
  }
}
</script>
