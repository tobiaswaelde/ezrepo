<template>
  <UModal
    v-model:open="open"
    :description="$t(`updateRequests.${mode}Description`)"
    :dismissible="!saving"
    :title="$t(`updateRequests.${mode}Title`)"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert
          v-if="saveError || loadError"
          color="error"
          icon="i-lucide-circle-alert"
          variant="subtle"
          :title="$t(errorText)"
        />
        <UFormField v-if="!updates" :label="$t('updateRequests.repository')">
          <USelect v-model="repositoryId" class="w-full" :disabled="saving" :items="repositoryItems" />
        </UFormField>

        <div v-if="loading" class="space-y-2">
          <USkeleton v-for="index in 3" :key="index" class="h-10 w-full" />
        </div>
        <p v-else-if="choices.length === 0 && !loadError" class="text-sm text-muted">
          {{ $t('updateRequests.noBundle') }}
        </p>
        <template v-else>
          <UCheckbox
            v-if="!updates && choices.length > 1"
            :disabled="saving"
            :label="$t('updateRequests.selectAll')"
            :model-value="selectAll"
            @update:model-value="toggleAll"
          />
          <div class="max-h-[50vh] space-y-4 overflow-y-auto">
            <section v-for="(group, index) in displayedGroups" :key="group.key">
              <h3 v-if="mode === 'selection'" class="text-sm font-semibold wrap-anywhere">
                {{ $t('updateRequests.pullRequestNumber', { number: index + 1 }) }} · {{ group.repository }}
              </h3>
              <ul class="divide-y divide-default">
                <li v-for="choice in group.updates" :key="choice.id" class="flex items-start gap-3 py-2">
                  <UCheckbox
                    v-if="!updates"
                    class="mt-0.5"
                    :aria-label="choice.packageName"
                    :disabled="saving"
                    :model-value="selectedIds.includes(choice.id)"
                    @update:model-value="toggle(choice.id)"
                  />
                  <div class="min-w-0 flex-1 text-sm">
                    <p class="font-medium wrap-anywhere">{{ choice.packageName }}</p>
                    <p class="font-mono text-xs">{{ choice.currentVersion }} → {{ choice.newVersion }}</p>
                    <p class="font-mono text-xs text-muted wrap-anywhere">{{ choice.manifest }}</p>
                  </div>
                  <UBadge v-if="mode === 'selection' && choice.updateType === 'MAJOR'" color="warning" variant="subtle">
                    {{ $t('packageUpdates.types.MAJOR') }}
                  </UBadge>
                </li>
              </ul>
            </section>
          </div>
        </template>
      </div>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="saving"
          :label="$t('updateRequests.close')"
          @click="open = false"
        />
        <UButton
          icon="i-lucide-check"
          :disabled="loading || selectedIds.length === 0"
          :label="
            selectedIds.length > 1
              ? $t('updateRequests.confirm', { count: selectedIds.length })
              : $t('updateRequests.approve')
          "
          :loading="saving"
          @click="approve"
        />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { PackageUpdate, UpdateRepositoryStatus, UpdateRequestDetail } from '~/types/api/resources';
import { groupUpdates } from '~/util/update-approval';

const props = defineProps<{
  /** Repository that a new bundle starts with. */
  initialRepositoryId?: string;
  /** Repositories in which the user can approve updates. */
  repositories: UpdateRepositoryStatus[];
  /** Updates selected in the table; without them, the dialog offers a bundle of one repository. */
  updates?: PackageUpdate[];
}>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{
  /** One pull request was approved. The dialog may still approve others. */
  approved: [request: UpdateRequestDetail, updates: PackageUpdate[]];
}>();

const api = useEzRepoApi();
const repositoryId = ref<string>();
const choices = ref<PackageUpdate[]>([]);
const selectedIds = ref<string[]>([]);
const loading = ref(false);
const loadError = ref(false);
const saving = ref(false);
const saveError = ref(false);
const partlyApproved = ref(false);
const mode = computed(() => {
  if (!props.updates) return 'bundle';
  if (props.updates.length > 1 || partlyApproved.value) return 'selection';
  return props.updates[0]?.updateType === 'MAJOR' ? 'major' : 'single';
});
const errorText = computed(() => {
  if (!saveError.value) return 'packageUpdates.loadError';
  return partlyApproved.value ? 'updateRequests.partialError' : 'updateRequests.approveError';
});
// A bundle also lists the updates that are not selected.
const displayedGroups = computed(() => groupUpdates(choices.value));
const repositoryItems = computed(() =>
  props.repositories.map((repository) => ({
    label: `${repository.repositoryOwner}/${repository.repositoryName}`,
    value: repository.repositoryId,
  })),
);
const selectAll = computed(() => {
  if (selectedIds.value.length === choices.value.length) return true;
  return selectedIds.value.length === 0 ? false : 'indeterminate';
});

watch(open, (isOpen) => {
  if (!isOpen) return;
  saveError.value = false;
  loadError.value = false;
  partlyApproved.value = false;
  if (props.updates) {
    setChoices(props.updates);
    return;
  }
  const initial = props.repositories.find((repository) => repository.repositoryId === props.initialRepositoryId);
  const nextId = (initial ?? props.repositories[0])?.repositoryId;
  // A changed selection loads its updates through the watcher below.
  if (nextId === repositoryId.value) void loadBundle();
  else repositoryId.value = nextId;
});
watch(repositoryId, () => {
  if (open.value && !props.updates) void loadBundle();
});

/** Offer updates and select all of them. */
function setChoices(updates: PackageUpdate[]): void {
  choices.value = updates;
  selectedIds.value = updates.map(({ id }) => id);
}

function toggle(id: string): void {
  selectedIds.value = selectedIds.value.includes(id)
    ? selectedIds.value.filter((selectedId) => selectedId !== id)
    : [...selectedIds.value, id];
}

function toggleAll(): void {
  selectedIds.value = selectAll.value === true ? [] : choices.value.map(({ id }) => id);
}

/** Load the patch and minor updates of the selected repository that are not in progress. */
async function loadBundle(): Promise<void> {
  const requestedId = repositoryId.value;
  setChoices([]);
  if (!requestedId) return;
  loading.value = true;
  loadError.value = false;
  try {
    const { items } = (await api.packageUpdates.listBundle(requestedId)).data;
    if (requestedId === repositoryId.value) setChoices(items.filter(({ activeRequestId }) => !activeRequestId));
  } catch {
    if (requestedId === repositoryId.value) loadError.value = true;
  } finally {
    if (requestedId === repositoryId.value) loading.value = false;
  }
}

/** Approve exactly the displayed versions with one request for each pull request, and keep those that failed. */
async function approve(): Promise<void> {
  saving.value = true;
  saveError.value = false;
  const selected = choices.value.filter(({ id }) => selectedIds.value.includes(id));
  const approvedIds = new Set<string>();
  for (const { updates } of groupUpdates(selected)) {
    try {
      const request = (await api.updateRequests.approve(updates.map(({ id }) => id))).data;
      for (const { id } of updates) approvedIds.add(id);
      emit('approved', request, updates);
    } catch {
      saveError.value = true;
    }
  }
  saving.value = false;
  if (!saveError.value) {
    open.value = false;
    return;
  }
  if (approvedIds.size === 0) return;
  partlyApproved.value = true;
  choices.value = choices.value.filter(({ id }) => !approvedIds.has(id));
  selectedIds.value = selectedIds.value.filter((id) => !approvedIds.has(id));
}
</script>
