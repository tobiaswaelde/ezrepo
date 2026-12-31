<template>
  <UModal
    v-model:open="open"
    :description="$t('updateRequests.planDescription')"
    :dismissible="!saving"
    :title="$t('updateRequests.planTitle')"
  >
    <template #body>
      <div class="space-y-4">
        <UAlert
          v-if="failed"
          color="error"
          icon="i-lucide-circle-alert"
          variant="subtle"
          :title="$t('updateRequests.planError')"
        />
        <ul class="max-h-[50vh] space-y-3 overflow-y-auto" :aria-label="$t('updateRequests.plannedPullRequests')">
          <li
            v-for="request in plan"
            :key="request.updates[0]!.id"
            class="space-y-2 rounded-md border border-default p-3 text-sm"
          >
            <p class="font-medium wrap-anywhere">{{ request.repositoryOwner }}/{{ request.repositoryName }}</p>
            <p v-if="request.major" class="flex items-start gap-2 text-warning">
              <UIcon class="mt-0.5 size-4 shrink-0" name="i-lucide-git-merge" aria-hidden="true" />
              {{ $t('updateRequests.planMajor') }}
            </p>
            <ul class="space-y-2">
              <li v-for="update in request.updates" :key="update.id">
                <p class="wrap-anywhere">{{ update.packageName }}</p>
                <p class="font-mono text-xs wrap-anywhere">{{ update.currentVersion }} → {{ update.newVersion }}</p>
                <p class="font-mono text-xs text-muted wrap-anywhere">{{ update.manifest }}</p>
              </li>
            </ul>
          </li>
        </ul>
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
          :disabled="updates.length === 0"
          :label="
            updates.length > 1 ? $t('updateRequests.confirm', { count: updates.length }) : $t('updateRequests.approve')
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
import type { PackageUpdate } from '~/types/api/resources';
import { planUpdateApprovals } from '~/util/update-approval-plan';

const props = defineProps<{
  /** Updates to approve. The page removes those that were approved. */
  updates: PackageUpdate[];
}>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{
  /** Reports the approved updates after every planned request was sent, also when some of them failed. */
  finished: [approvedIds: string[]];
}>();

const api = useEzRepoApi();
const saving = ref(false);
const failed = ref(false);
const plan = computed(() => planUpdateApprovals(props.updates));

watch(open, (isOpen) => {
  if (isOpen) failed.value = false;
});

/** Send one request per planned pull request. A failure does not stop the others. */
async function approve(): Promise<void> {
  saving.value = true;
  failed.value = false;
  const approvedIds: string[] = [];
  let hasFailure = false;
  for (const { updates } of plan.value) {
    const ids = updates.map(({ id }) => id);
    try {
      await api.updateRequests.approve(ids);
      approvedIds.push(...ids);
    } catch {
      hasFailure = true;
    }
  }
  saving.value = false;
  failed.value = hasFailure;
  if (!hasFailure) open.value = false;
  emit('finished', approvedIds);
}
</script>
