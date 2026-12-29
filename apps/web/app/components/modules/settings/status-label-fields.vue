<template>
  <fieldset class="space-y-4 border-t border-default pt-6" data-guide="system-status-labels" :disabled="disabled">
    <legend class="sr-only">{{ $t('settings.statusLabels.title') }}</legend>
    <div class="flex items-start justify-between gap-3">
      <div>
        <h3 class="font-medium">{{ $t('settings.statusLabels.title') }}</h3>
        <p class="text-sm text-muted">{{ $t('settings.statusLabels.description') }}</p>
      </div>
      <CommonDocsLink area="statusLabels" />
    </div>
    <div class="grid gap-4 sm:grid-cols-2">
      <UFormField
        v-for="state in workItemStates"
        :key="state"
        :error="problems[state]"
        :label="$t(`inbox.states.${state}`)"
        :name="`statusLabels.${state}`"
      >
        <UInput
          v-model="labels[state]"
          autocapitalize="off"
          class="w-full"
          spellcheck="false"
          :disabled="disabled"
          :placeholder="$t('settings.statusLabels.none')"
        />
      </UFormField>
    </div>
  </fieldset>
</template>

<script setup lang="ts">
import { workItemStates, type StatusLabels, type WorkItemState } from '~/types/api/resources';
import { findStatusLabelProblem } from '~/util/status-labels';

defineProps<{ disabled: boolean }>();
const labels = defineModel<StatusLabels>({ required: true });

const { t } = useI18n();
const problems = computed(() => {
  const messages: Partial<Record<WorkItemState, string>> = {};
  for (const state of workItemStates) {
    const problem = findStatusLabelProblem(labels.value, state);
    if (problem) messages[state] = t(`settings.statusLabels.problems.${problem}`);
  }
  return messages;
});
</script>
