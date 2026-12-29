<template>
  <section class="flex min-h-0 min-w-0 flex-col" data-inbox-details :aria-busy="loading">
    <div v-if="compact" class="flex shrink-0 items-center justify-between border-b border-default px-2 py-1">
      <UButton
        class="min-h-11"
        color="neutral"
        icon="i-lucide-chevron-left"
        size="lg"
        variant="ghost"
        :label="$t('inbox.title')"
        :to="backTo"
      />
      <UButton
        v-if="subject"
        class="min-h-11 min-w-11 justify-center"
        color="neutral"
        icon="i-lucide-external-link"
        rel="noreferrer"
        size="lg"
        target="_blank"
        variant="ghost"
        :aria-label="$t('workItems.openProvider')"
        :to="subject.url"
      />
    </div>

    <div ref="scroller" class="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
      <div class="mx-auto max-w-4xl space-y-5">
        <UAlert
          v-if="loadError"
          color="error"
          icon="i-lucide-circle-alert"
          variant="subtle"
          :actions="[{ color: 'neutral', label: $t('inbox.retry'), onClick: () => emit('reload') }]"
          :title="$t('inbox.details.loadError')"
        />
        <template v-else-if="item">
          <UAlert
            v-if="outdated"
            color="warning"
            icon="i-lucide-triangle-alert"
            role="alert"
            variant="subtle"
            :description="$t('inbox.details.changedDescription')"
            :title="$t('inbox.details.changedTitle')"
          />
          <ModulesInboxDetailsHeader ref="header" :item="item" />
          <div v-if="!compact" class="flex flex-wrap items-center gap-2">
            <ModulesInboxDecisionActions
              :deciding="deciding"
              :decisions="item.decisions"
              @decide="emit('decide', $event)"
            />
            <UButton
              v-if="subject"
              class="ml-auto min-h-11"
              color="neutral"
              rel="noreferrer"
              size="lg"
              target="_blank"
              trailing-icon="i-lucide-external-link"
              variant="outline"
              :label="$t('workItems.openProvider')"
              :to="subject.url"
            />
          </div>
          <p v-if="item.decisions.includes('APPROVE')" class="text-sm text-muted">
            {{ $t('inbox.details.approveNote') }}
          </p>
          <UAlert
            v-if="item.updateRequestId"
            color="info"
            icon="i-lucide-package-open"
            variant="subtle"
            :actions="[
              {
                color: 'neutral',
                label: $t('inbox.details.openPackageUpdate'),
                size: 'lg',
                to: `/updates/${item.updateRequestId}`,
              },
            ]"
            :title="$t('inbox.details.packageUpdate')"
          />
          <ModulesInboxDetailsChanges v-if="item.pullRequest" :pull-request="item.pullRequest" />
          <UCard>
            <template #header>
              <h3 class="font-semibold">{{ $t('workItems.description') }}</h3>
            </template>
            <CommonSafeMarkdown v-if="subject?.body" :source="subject.body" />
            <p v-else class="text-sm text-muted">{{ $t('workItems.noDescription') }}</p>
          </UCard>
          <ModulesInboxDetailsComments :key="item.id" :id="item.id" />
          <ModulesInboxDetailsHistory :transitions="item.history" />
        </template>
        <template v-else-if="loading">
          <USkeleton class="h-24 w-full" />
          <USkeleton class="h-64 w-full" />
        </template>
        <div v-else class="py-16 text-center text-muted">
          <UIcon class="mx-auto size-8" name="i-lucide-mail-open" />
          <p class="mt-3">{{ $t('inbox.details.select') }}</p>
        </div>
      </div>
    </div>

    <ModulesInboxDecisionActions
      v-if="compact && item"
      compact
      class="shrink-0 border-t border-default bg-elevated p-3"
      data-inbox-action-bar
      :deciding="deciding"
      :decisions="item.decisions"
      @decide="emit('decide', $event)"
    />
  </section>
</template>

<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router';

import type { AvailableWorkItemDecision, WorkItemDetail } from '~/types/api/resources';

const props = defineProps<{
  /** Moves the focus to the heading once an entry was opened. */
  autofocus: boolean;
  backTo: RouteLocationRaw;
  /** Shows the details as a page of their own with the actions at the lower edge. */
  compact: boolean;
  deciding: AvailableWorkItemDecision | null;
  item: WorkItemDetail | null;
  loadError: boolean;
  loading: boolean;
  outdated: boolean;
}>();
const emit = defineEmits<{ decide: [kind: AvailableWorkItemDecision]; reload: [] }>();

const scroller = useTemplateRef<HTMLElement>('scroller');
const header = useTemplateRef<{ focus: () => void }>('header');
const subject = computed(() => props.item?.issue ?? props.item?.pullRequest ?? null);

// An outdated decision shows the changed content from the top.
watch(
  () => [props.item?.id, props.outdated] as const,
  ([id, outdated]) => {
    if (!id) return;
    if (scroller.value) scroller.value.scrollTop = 0;
    if (props.autofocus || outdated) header.value?.focus();
  },
  { flush: 'post', immediate: true },
);
</script>
