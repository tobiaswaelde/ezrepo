<template>
  <UAlert
    v-if="item.state === 'FAILED'"
    color="error"
    icon="i-lucide-circle-alert"
    variant="subtle"
    :description="item.stateReason ? $t(`inbox.reasons.${item.stateReason}`) : undefined"
    :title="$t(item.pullRequest ? 'inbox.details.mergeFailed' : 'inbox.details.failed')"
  />
  <UAlert
    v-if="blocker"
    color="neutral"
    icon="i-lucide-info"
    variant="subtle"
    :description="$t(`inbox.blockers.${blocker}`)"
    :title="$t('inbox.details.approvalUnavailable')"
  />
  <p v-else-if="item.decisions.includes('APPROVE')" class="text-sm text-muted">
    {{ $t(item.mergesAfterApproval ? 'inbox.details.mergeNote' : 'inbox.details.approveNote') }}
  </p>
</template>

<script setup lang="ts">
import type { WorkItemDetail } from '~/types/api/resources';

const props = defineProps<{ item: WorkItemDetail }>();
/** The reason matters only while a decision is pending. */
const blocker = computed(() => (['FAILED', 'NEW'].includes(props.item.state) ? props.item.approvalBlocker : null));
</script>
