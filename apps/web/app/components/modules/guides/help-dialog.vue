<template>
  <UModal
    v-model:open="open"
    scrollable
    :content="dialogFocus"
    :description="$t('guides.help.description')"
    :title="$t('guides.help.title')"
    :ui="{ content: 'sm:max-w-2xl', footer: 'flex-col items-stretch gap-4' }"
  >
    <template #body>
      <ul class="space-y-2" :aria-label="$t('guides.help.list')">
        <li v-for="{ guide, isLoading, isUnavailable } in guides" :key="guide.key">
          <button
            class="flex w-full items-start gap-3 rounded-lg p-3 text-start ring ring-default enabled:cursor-pointer enabled:hover:bg-elevated focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-not-allowed"
            type="button"
            :aria-busy="isLoading"
            :data-guide-entry="guide.key"
            :disabled="isLoading || isUnavailable"
            @click="play(guide)"
          >
            <UIcon
              class="mt-0.5 size-5 shrink-0"
              :class="[isUnavailable ? 'text-dimmed' : 'text-primary', { 'animate-spin': isLoading }]"
              :name="isLoading ? 'i-lucide-loader-circle' : 'i-lucide-circle-play'"
            />
            <span class="min-w-0 flex-1">
              <span class="block font-medium" :class="isUnavailable ? 'text-muted' : 'text-highlighted'">
                {{ $t(guide.title) }}
              </span>
              <span class="block text-sm text-muted">{{ describe(guide, isUnavailable) }}</span>
              <span v-if="guide.isWorkflow && progress" class="block text-sm text-toned">
                {{ $t('guides.setup.progress', { finished: finishedSteps, total: setupSteps.length }) }}
              </span>
            </span>
            <UBadge v-if="own" class="shrink-0" variant="subtle" :color="statusColors[getStatus(guide)]">
              {{ $t(`guides.help.status.${getStatus(guide)}`) }}
            </UBadge>
          </button>
        </li>
      </ul>
    </template>
    <template #footer>
      <USwitch
        :description="$t('guides.help.autoStartDescription')"
        :disabled="saving"
        :label="$t('guides.help.autoStart')"
        :loading="saving"
        :model-value="own?.autoStart ?? false"
        @update:model-value="changeAutoStart"
      />
      <div class="flex items-center justify-between gap-2">
        <UButton
          color="neutral"
          icon="i-lucide-rotate-ccw"
          variant="soft"
          :label="$t('guides.help.reset')"
          :loading="resetting"
          @click="showAllAgain"
        />
        <CommonDocsLink area="guides" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';

import { useDialogFocus } from '~/composables/app/dialog-focus';
import { useGuideHelp } from '~/composables/app/guide-help';
import { useGuides } from '~/composables/app/guides';
import { useSetupProgress } from '~/composables/app/setup-progress';
import type { GuideDefinition } from '~/guides/types';

const statusColors = { finished: 'success', new: 'primary', skipped: 'neutral', updated: 'info' } as const;

const { t, te } = useI18n();
const toast = useToast();
const dialogFocus = useDialogFocus();
const { failed, guides, loadEntries, open, play } = useGuideHelp();
const { getStatus, load, own, reset, setAutoStart } = useGuides();
const { finishedSteps, progress, refresh, setupSteps } = useSetupProgress();
const saving = ref(false);
const resetting = ref(false);

/** Explain what a guide shows, or why it cannot play. */
function describe(guide: GuideDefinition, isUnavailable: boolean): string {
  if (!isUnavailable) return t(guide.description);
  const reason = `guides.help.needsEntry.${guide.key}`;
  return t(!failed.value && te(reason) ? reason : 'guides.help.entryError');
}

/** Turn the automatic start on or off. */
async function changeAutoStart(value: boolean): Promise<void> {
  saving.value = true;
  try {
    await setAutoStart(value);
  } catch {
    toast.add({ color: 'error', title: t('guides.saveError') });
  } finally {
    saving.value = false;
  }
}

/** Mark all guides as new, so that they start again on the next visit of their page. */
async function showAllAgain(): Promise<void> {
  resetting.value = true;
  try {
    await reset();
    toast.add({ color: 'success', title: t('guides.help.resetDone') });
  } catch {
    toast.add({ color: 'error', title: t('guides.saveError') });
  } finally {
    resetting.value = false;
  }
}

watch(open, (isOpen) => {
  if (!isOpen) return;
  void load();
  void loadEntries();
  if (guides.value.some(({ guide }) => guide.isWorkflow)) void refresh();
});
</script>
