<template>
  <UModal
    v-model:open="open"
    :description="$t('runners.createDescription')"
    :dismissible="!saving && !createdToken"
    :title="$t(runner ? 'runners.editTitle' : 'runners.createTitle')"
  >
    <template #body>
      <div v-if="createdToken" class="space-y-4">
        <UAlert
          color="warning"
          icon="i-lucide-key-round"
          variant="subtle"
          :description="$t('runners.secretDescription')"
          :title="$t('runners.secretTitle')"
        />
        <UFormField :label="$t('runners.token')">
          <UInput class="w-full font-mono" readonly :model-value="createdToken">
            <template #trailing>
              <UButton
                color="neutral"
                size="xs"
                variant="ghost"
                :aria-label="$t('runners.copy')"
                :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
                @click="copyToken"
              />
            </template>
          </UInput>
        </UFormField>
        <div class="flex justify-end">
          <UButton color="neutral" variant="soft" :label="$t('runners.done')" @click="open = false" />
        </div>
      </div>
      <UForm v-else class="space-y-4" :state="form" @submit="save">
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
const emit = defineEmits<{ saved: [] }>();
const api = useEzRepoApi();
const form = reactive<RunnerInput>({ name: '', repositoryIds: [] });
const repositories = ref<Array<{ label: string; value: string }>>([]);
const repositoriesLoading = ref(false);
const saving = ref(false);
const saveError = ref(false);
const createdToken = ref('');
const copied = ref(false);

watch(open, (isOpen) => {
  createdToken.value = '';
  if (!isOpen) return;
  form.name = props.runner?.name ?? '';
  form.repositoryIds = props.runner?.repositories.map(({ id }) => id) ?? [];
  saveError.value = false;
  copied.value = false;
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
    if (props.runner) {
      await api.runners.update(props.runner.id, input);
      open.value = false;
    } else {
      createdToken.value = (await api.runners.create(input)).data.token;
    }
    emit('saved');
  } catch {
    saveError.value = true;
  } finally {
    saving.value = false;
  }
}

async function copyToken(): Promise<void> {
  await navigator.clipboard.writeText(createdToken.value);
  copied.value = true;
}
</script>
