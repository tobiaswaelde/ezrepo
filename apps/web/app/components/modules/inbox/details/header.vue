<template>
  <header>
    <p class="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
      <span class="wrap-anywhere">{{ item.repositoryOwner }}/{{ item.repositoryName }}</span>
      <span aria-hidden="true">·</span>
      <span>{{ $t(`inbox.kinds.${item.kind}`) }} #{{ item.number }}</span>
      <ModulesInboxStateBadge :state="item.state" />
    </p>
    <h2
      ref="heading"
      class="mt-2 text-xl font-semibold text-highlighted outline-none wrap-anywhere sm:text-2xl"
      tabindex="-1"
    >
      {{ item.title }}
    </h2>
    <div class="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted">
      <template v-if="subject?.author">
        <span>{{ $t('inbox.details.by', { name: subject.author.username }) }}</span>
        <span aria-hidden="true">·</span>
      </template>
      <ModulesInboxRelativeTime :value="item.providerCreatedAt" />
      <ModulesWorkItemsLabels v-if="subject?.labels.length" :labels="subject.labels" />
    </div>
    <dl v-if="facts.length > 0" class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
      <div v-for="fact in facts" :key="fact.label" class="flex gap-1.5">
        <dt class="text-muted">{{ fact.label }}</dt>
        <dd class="wrap-anywhere">{{ fact.value }}</dd>
      </div>
    </dl>
  </header>
</template>

<script setup lang="ts">
import type { WorkItemDetail } from '~/types/api/resources';

const props = defineProps<{ item: WorkItemDetail }>();
const { t } = useI18n();
const heading = useTemplateRef<HTMLElement>('heading');
const subject = computed(() => props.item.issue ?? props.item.pullRequest);
const facts = computed(() =>
  [
    { label: t('inbox.details.assignees'), value: subject.value?.assignees.map((user) => user.username).join(', ') },
    { label: t('workItems.milestone'), value: props.item.issue?.milestone },
  ].filter(({ value }) => value),
);

defineExpose({ focus: (): void => heading.value?.focus({ preventScroll: true }) });
</script>
