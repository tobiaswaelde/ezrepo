<template>
  <UModal
    v-model:open="open"
    :description="$t('runners.createDescription')"
    :dismissible="!saving"
    :title="$t(runner ? 'runners.editTitle' : 'runners.createTitle')"
  >
    <template #body>
      <UForm class="space-y-4" :state="form" @submit="save">
        <UAlert
          v-if="saveError"
          color="error"
          icon="i-lucide-circle-alert"
          variant="subtle"
          :title="$t('runners.saveError')"
        />
        <UFormField name="name" :label="$t('runners.name')" required>
          <UInput v-model="form.name" class="w-full" maxlength="100" :placeholder="$t('runners.namePlaceholder')" />
        </UFormField>
        <UFormField name="repositoryIds" :help="$t('runners.repositoriesHelp')" :label="$t('runners.repositories')">
          <USelectMenu
            v-model="form.repositoryIds"
            class="w-full"
            multiple
            value-key="value"
            :items="repositories"
            :loading="repositoriesLoading"
          />
        </UFormField>
        <div class="flex justify-end border-t border-default pt-4">
          <UButton
            type="submit"
            :disabled="!form.name.trim()"
            :label="$t(runner ? 'runners.save' : 'runners.create')"
            :loading="saving"
          />
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { Runner, RunnerInput } from '~/types/api/resources';

const props = defineProps<{ runner?: Runner }>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ created: [runner: Runner]; saved: [] }>();
const api = useEzRepoApi();
const form = reactive<RunnerInput>({ name: '', repositoryIds: [] });
const repositories = ref<Array<{ label: string; value: string }>>([]);
const repositoriesLoading = ref(false);
const saving = ref(false);
const saveError = ref(false);

watch(open, (isOpen) => {
  if (!isOpen) return;
  form.name = props.runner?.name ?? '';
  form.repositoryIds = props.runner?.repositories.map(({ id }) => id) ?? [];
  saveError.value = false;
  void loadRepositories();
});

async function loadRepositories(): Promise<void> {
  repositoriesLoading.value = true;
  try {
    const { data } = await api.notificationChannels.manageableRepositories();
    repositories.value = data.map(({ id, name, owner }) => ({ label: `${owner}/${name}`, value: id }));
  } catch {
    saveError.value = true;
  } finally {
    repositoriesLoading.value = false;
  }
}

async function save(): Promise<void> {
  saving.value = true;
  saveError.value = false;
  const input = { name: form.name.trim(), repositoryIds: form.repositoryIds };
  try {
    const created = props.runner ? undefined : (await api.runners.create(input)).data;
    if (props.runner) await api.runners.update(props.runner.id, input);
    open.value = false;
    emit('saved');
    if (created) emit('created', created);
  } catch {
    saveError.value = true;
  } finally {
    saving.value = false;
  }
}
</script>
