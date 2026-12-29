<template>
  <form class="space-y-4 border-t border-default pt-4" @submit.prevent="save">
    <div class="flex items-start justify-between gap-3">
      <div>
        <h4 class="font-medium">{{ $t('updateRequests.aiSettingsTitle') }}</h4>
        <p class="text-sm text-muted">{{ $t('updateRequests.aiSettingsDescription') }}</p>
      </div>
      <CommonDocsLink area="aiRepair" />
    </div>
    <UAlert
      v-if="saveError"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('updateRequests.settingsError')"
    />
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        :error="keyValid ? undefined : $t('updateRequests.codingProjectInvalid')"
        :hint="$t('updateRequests.codingProjectHint')"
        :label="$t('updateRequests.codingProject')"
      >
        <UInput v-model.trim="codingProjectKey" class="w-full" :maxlength="100" />
      </UFormField>
      <UFormField :label="$t('updateRequests.aiTimeLimit')">
        <UInputNumber v-model="aiTimeLimitMinutes" class="w-full" :max="240" :min="1" />
      </UFormField>
    </div>
    <UButton
      icon="i-lucide-save"
      type="submit"
      :disabled="!changed || !keyValid"
      :label="$t('updateRequests.saveSettings')"
      :loading="saving"
    />
  </form>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { Repository } from '~/types/api/resources';

const props = defineProps<{ repository: Repository }>();
const emit = defineEmits<{ updated: [repository: Repository] }>();

const api = useEzRepoApi();
const codingProjectKey = ref(props.repository.codingProjectKey ?? '');
const aiTimeLimitMinutes = ref(props.repository.aiTimeLimitMinutes);
const saving = ref(false);
const saveError = ref(false);
const keyValid = computed(() => /^(?:[A-Za-z0-9][A-Za-z0-9._-]*)?$/.test(codingProjectKey.value));
const changed = computed(
  () =>
    codingProjectKey.value !== (props.repository.codingProjectKey ?? '') ||
    aiTimeLimitMinutes.value !== props.repository.aiTimeLimitMinutes,
);

async function save(): Promise<void> {
  const input = { aiTimeLimitMinutes: aiTimeLimitMinutes.value, codingProjectKey: codingProjectKey.value || null };
  saving.value = true;
  saveError.value = false;
  try {
    await api.repositories.update(props.repository.id, input);
    emit('updated', { ...props.repository, ...input });
  } catch {
    saveError.value = true;
  } finally {
    saving.value = false;
  }
}
</script>
