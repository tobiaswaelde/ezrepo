<template>
  <UCard>
    <template #header>
      <h3 class="font-semibold">{{ $t('inbox.details.changes') }}</h3>
    </template>
    <i18n-t class="text-sm wrap-anywhere" keypath="inbox.details.branches" scope="global" tag="p">
      <template #source>
        <code>{{ pullRequest.sourceBranch }}</code>
      </template>
      <template #target>
        <code>{{ pullRequest.targetBranch }}</code>
      </template>
    </i18n-t>
    <div class="mt-3 flex flex-wrap items-center gap-2 text-sm">
      <span class="text-muted">{{ $t('pullRequests.workflowStatus') }}</span>
      <UBadge variant="subtle" :color="statusColor">
        {{ $t(`workItems.workflowStatuses.${pullRequest.workflowStatus}`) }}
      </UBadge>
      <UBadge v-if="pullRequest.draft" color="neutral" variant="subtle">{{ $t('pullRequests.draft') }}</UBadge>
      <UBadge v-if="pullRequest.workflowApprovalRequired" color="warning" variant="subtle">
        {{ $t('pullRequests.approvalRequired') }}
      </UBadge>
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { PullRequest } from '~/types/api/resources';

const props = defineProps<{ pullRequest: PullRequest }>();
const colors = {
  CANCELLED: 'warning',
  FAILED: 'error',
  PENDING: 'info',
  RUNNING: 'info',
  SUCCESS: 'success',
  UNKNOWN: 'neutral',
} as const;
const statusColor = computed(() => colors[props.pullRequest.workflowStatus]);
</script>
