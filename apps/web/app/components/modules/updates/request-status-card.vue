<template>
  <UCard :ui="{ body: 'space-y-4' }">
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
    <div class="flex flex-wrap gap-2">
      <UButton
        v-if="canConfirm"
        icon="i-lucide-git-merge"
        :label="$t('updateRequests.confirmMerge')"
        @click="confirmOpen = true"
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

  <UModal
    v-model:open="confirmOpen"
    :description="$t('updateRequests.confirmMergeDescription')"
    :dismissible="!merging"
    :title="$t('updateRequests.confirmMergeTitle')"
  >
    <template #body>
      <dl class="text-sm">
        <dt class="text-muted">{{ $t('updateRequests.commit') }}</dt>
        <dd class="font-mono wrap-anywhere">{{ request.headSha }}</dd>
      </dl>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="merging"
          :label="$t('updateRequests.close')"
          @click="confirmOpen = false"
        />
        <UButton
          icon="i-lucide-git-merge"
          :label="$t('updateRequests.confirmMerge')"
          :loading="merging"
          @click="confirmMerge"
        />
      </div>
    </template>
  </UModal>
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
const confirmOpen = ref(false);
const merging = ref(false);
const canConfirm = computed(() => props.request.canManage && props.request.state === 'AWAITING_MERGE');
const waitsForRunner = computed(() =>
  props.request.jobs.some(({ status }) => status === 'AVAILABLE' || status === 'LEASED'),
);

// A new commit needs a new look at the pull request before it can be confirmed.
watch(
  () => props.request.headSha,
  () => {
    confirmOpen.value = false;
  },
);

async function cancel(): Promise<void> {
  if (!window.confirm(t('updateRequests.cancelConfirm'))) return;
  cancelling.value = true;
  await perform(() => api.updateRequests.cancel(props.request.id));
  cancelling.value = false;
}

async function confirmMerge(): Promise<void> {
  const { headSha, id } = props.request;
  if (!headSha) return;
  merging.value = true;
  await perform(() => api.updateRequests.confirmMerge(id, headSha));
  merging.value = false;
  confirmOpen.value = false;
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
