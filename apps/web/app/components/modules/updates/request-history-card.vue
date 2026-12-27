<template>
  <UCard>
    <template #header>
      <h2 class="font-semibold">{{ $t('updateRequests.history') }}</h2>
    </template>
    <ol class="space-y-4" :aria-label="$t('updateRequests.history')">
      <li v-for="entry in entries" :key="entry.id" class="flex gap-3">
        <UIcon class="mt-0.5 size-5 shrink-0" :class="entry.color" :name="entry.icon" />
        <div class="min-w-0 text-sm">
          <p class="font-medium wrap-anywhere">{{ entry.title }}</p>
          <p class="text-muted">{{ entry.details }}</p>
        </div>
      </li>
    </ol>
  </UCard>
</template>

<script setup lang="ts">
import { useDateTime } from '~/composables/use-date-time';
import type { UpdateJob, UpdateRequestDetail } from '~/types/api/resources';

const props = defineProps<{ request: UpdateRequestDetail }>();
const { t } = useI18n();
const { formatDateTime } = useDateTime();
const jobIcons: Record<UpdateJob['status'], { color: string; icon: string }> = {
  AVAILABLE: { color: 'text-muted', icon: 'i-lucide-clock' },
  CANCELLED: { color: 'text-muted', icon: 'i-lucide-ban' },
  FAILED: { color: 'text-error', icon: 'i-lucide-circle-x' },
  LEASED: { color: 'text-info', icon: 'i-lucide-loader' },
  NO_CHANGE: { color: 'text-muted', icon: 'i-lucide-circle-minus' },
  SUCCEEDED: { color: 'text-success', icon: 'i-lucide-circle-check' },
};

/** Decisions and steps in the order in which they were created. */
const entries = computed(() =>
  [
    ...props.request.decisions.map((decision) => ({
      color: 'text-primary',
      createdAt: decision.createdAt,
      details: `${decision.username} · ${formatDateTime(decision.createdAt)}`,
      icon: 'i-lucide-user-check',
      id: decision.id,
      title: t(`updateRequests.decisions.${decision.kind}`),
    })),
    ...props.request.jobs.map((job) => ({
      ...jobIcons[job.status],
      createdAt: job.createdAt,
      details: [
        t(`updateRequests.jobStatus.${job.status}`),
        ...(job.errorCode ? [t(`updateRequests.errors.${job.errorCode}`)] : []),
        formatDateTime(job.finishedAt ?? job.startedAt ?? job.createdAt),
      ].join(' · '),
      id: job.id,
      title: t(`updateRequests.jobs.${job.kind}`, { rule: job.repairRule ?? '' }),
    })),
  ].sort((first, second) => Date.parse(first.createdAt) - Date.parse(second.createdAt)),
);
</script>
