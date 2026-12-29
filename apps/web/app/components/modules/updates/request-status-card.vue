<template>
  <UCard data-guide="update-status" :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="font-semibold">{{ $t('updateRequests.state') }}</h2>
        <UBadge variant="subtle" :color="getColor(request.state)">
          {{ $t(`updateRequests.states.${request.state}`) }}
        </UBadge>
      </div>
    </template>

    <UAlert
      v-if="actionError"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('updateRequests.actionError')"
    />
    <p>
      {{
        request.cancelReason
          ? $t(`updateRequests.cancelReasons.${request.cancelReason}`)
          : $t(`updateRequests.descriptions.${request.state}`)
      }}
    </p>
    <p v-if="waitsForRunner" class="text-sm text-muted">
      {{
        request.runnerLastSeenAt
          ? $t('updateRequests.runnerLastSeen', { date: formatDateTime(request.runnerLastSeenAt) })
          : $t('updateRequests.runnerNeverSeen')
      }}
    </p>
    <p v-if="needsHelp && request.aiRepairBlocker" class="text-sm text-muted">
      {{ $t(`updateRequests.aiRepairBlockers.${request.aiRepairBlocker}`) }}
    </p>
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="request.canManage && request.state === 'AWAITING_MERGE'"
        icon="i-lucide-git-merge"
        :label="$t('updateRequests.confirmMerge')"
        @click="mergeOpen = true"
      />
      <UButton
        v-if="needsHelp && !request.aiRepairBlocker"
        icon="i-lucide-sparkles"
        :label="$t('updateRequests.allowAiRepair')"
        @click="aiRepairOpen = true"
      />
      <UButton
        v-if="request.pullRequestUrl"
        color="neutral"
        icon="i-lucide-git-pull-request"
        rel="noreferrer"
        target="_blank"
        variant="soft"
        :label="$t('updateRequests.pullRequest', { number: `#${request.pullRequestNumber}` })"
        :to="request.pullRequestUrl"
      />
      <UButton
        v-if="request.failureUrl"
        color="error"
        icon="i-lucide-circle-x"
        rel="noreferrer"
        target="_blank"
        variant="soft"
        :label="$t('updateRequests.failedCheck')"
        :to="request.failureUrl"
      />
      <UButton
        v-if="request.canManage && isActive(request.state)"
        color="error"
        icon="i-lucide-ban"
        variant="ghost"
        :label="$t('updateRequests.cancel')"
        :loading="cancelling"
        @click="cancel"
      />
    </div>
  </UCard>

  <ModulesUpdatesCommitConfirmDialog
    v-model:open="mergeOpen"
    icon="i-lucide-git-merge"
    :confirm-label="$t('updateRequests.confirmMerge')"
    :description="$t('updateRequests.confirmMergeDescription')"
    :head-sha="request.headSha"
    :loading="confirming"
    :title="$t('updateRequests.confirmMergeTitle')"
    @confirm="confirm(api.updateRequests.confirmMerge)"
  />
  <ModulesUpdatesCommitConfirmDialog
    v-model:open="aiRepairOpen"
    icon="i-lucide-sparkles"
    :confirm-label="$t('updateRequests.allowAiRepair')"
    :description="$t('updateRequests.aiRepairDescription', { minutes: request.aiTimeLimitMinutes })"
    :head-sha="request.headSha"
    :loading="confirming"
    :title="$t('updateRequests.aiRepairTitle')"
    @confirm="confirm(api.updateRequests.allowAiRepair)"
  />
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useUpdateRequestState } from '~/composables/enums/update-request-state';
import { useDateTime } from '~/composables/use-date-time';
import type { UpdateRequestDetail } from '~/types/api/resources';

const props = defineProps<{ request: UpdateRequestDetail }>();
const emit = defineEmits<{
  /** Asks the page to load the current state after a refused action. */
  refresh: [];
  updated: [request: UpdateRequestDetail];
}>();

const { t } = useI18n();
const api = useEzRepoApi();
const { formatDateTime } = useDateTime();
const { getColor, isActive } = useUpdateRequestState();
const actionError = ref(false);
const cancelling = ref(false);
const confirming = ref(false);
const mergeOpen = ref(false);
const aiRepairOpen = ref(false);
const needsHelp = computed(() => props.request.canManage && props.request.state === 'NEEDS_HELP');
const waitsForRunner = computed(() =>
  props.request.jobs.some(({ status }) => status === 'AVAILABLE' || status === 'LEASED'),
);

async function cancel(): Promise<void> {
  if (!window.confirm(t('updateRequests.cancelConfirm'))) return;
  cancelling.value = true;
  await perform(() => api.updateRequests.cancel(props.request.id));
  cancelling.value = false;
}

/** Confirm the displayed commit for a merge or an AI repair. */
async function confirm(action: (id: string, headSha: string) => Promise<{ data: UpdateRequestDetail }>): Promise<void> {
  const { headSha, id } = props.request;
  if (!headSha) return;
  confirming.value = true;
  await perform(() => action(id, headSha));
  confirming.value = false;
  mergeOpen.value = false;
  aiRepairOpen.value = false;
}

/** Run one action and show its result or the changed state. */
async function perform(action: () => Promise<{ data: UpdateRequestDetail }>): Promise<void> {
  actionError.value = false;
  try {
    emit('updated', (await action()).data);
  } catch {
    actionError.value = true;
    emit('refresh');
  }
}
</script>
