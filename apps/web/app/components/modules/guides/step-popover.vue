<template>
  <UPopover
    :content="content"
    :dismissible="false"
    :open="true"
    :reference="reference"
    :ui="{
      content: [
        'shadow-2xl ring-accented motion-reduce:animate-none!',
        sheet ? 'w-screen rounded-none border-default' : 'w-88 max-w-[calc(100vw-1.5rem)]',
        sheet === 'top' ? 'rounded-b-xl' : sheet === 'bottom' ? 'rounded-t-xl' : undefined,
      ],
    }"
  >
    <template #content>
      <div class="mx-auto max-w-2xl space-y-4 p-4">
        <div class="space-y-1.5">
          <div class="flex items-start justify-between gap-3">
            <h2 class="font-semibold text-highlighted">{{ title }}</h2>
            <span class="shrink-0 pt-0.5 text-xs text-muted">{{ t('guides.progress', { current, total }) }}</span>
          </div>
          <div :id="descriptionId" class="space-y-1.5 text-sm text-toned">
            <p>{{ description }}</p>
            <p v-if="waitsForTarget" class="font-medium text-highlighted">{{ t('guides.selectTarget') }}</p>
            <p v-else-if="hidesNext" class="font-medium text-highlighted">{{ t('guides.waitsForCompletion') }}</p>
            <p v-if="waitsForProgress" class="flex items-center gap-2 text-muted" role="status">
              <UIcon class="size-4 animate-spin motion-reduce:animate-none" name="i-lucide-loader-circle" />
              {{ t('guides.setup.waiting') }}
            </p>
            <p v-if="problems" class="text-warning" data-guide-problems role="status">{{ problems }}</p>
          </div>
        </div>
        <UButton
          v-if="offersToTurnOff"
          class="-mx-2.5"
          color="neutral"
          size="sm"
          variant="link"
          :label="t('guides.turnOff')"
          @click="emit('turnOff')"
        />
        <div v-if="links" class="flex flex-wrap gap-2">
          <UButton
            v-for="link in links"
            :key="link.to"
            color="neutral"
            size="sm"
            trailing-icon="i-lucide-arrow-right"
            variant="soft"
            :label="t(link.label)"
            @click="emit('follow', link.to)"
          />
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <UButton color="neutral" size="sm" variant="ghost" :label="t('guides.skip')" @click="emit('skip')" />
          <CommonDocsLink v-if="docs" :area="docs" />
          <span class="flex-1" />
          <UButton
            v-if="canGoBack"
            color="neutral"
            size="sm"
            variant="soft"
            :label="t('guides.back')"
            @click="emit('back')"
          />
          <UButton
            v-if="lastStepLabel"
            color="neutral"
            size="sm"
            variant="soft"
            :label="lastStepLabel"
            @click="emit('lastStep')"
          />
          <UButton
            v-if="!waitsForTarget && !hidesNext"
            size="sm"
            :label="nextLabel ?? (current < total ? t('guides.next') : t('guides.finish'))"
            @click="emit('next')"
          />
        </div>
      </div>
    </template>
  </UPopover>
</template>

<script setup lang="ts">
import { computed, defineEmits, defineProps, useId } from 'vue';

import type { DocsArea } from '~/util/docs-links';
import { findGuideBubble } from '~/util/guide-targets';

const props = defineProps<{
  canGoBack?: boolean;
  current: number;
  description: string;
  docs?: Exclude<DocsArea, 'databaseUpdate'>;
  /** Whether only the action of the user continues the guide. */
  hidesNext?: boolean;
  /** Text of an additional button that goes to the last step. */
  lastStepLabel?: string;
  /** Pages to continue with. */
  links?: readonly { label: string; to: string }[];
  nextLabel?: string;
  offersToTurnOff?: boolean;
  /** Help for a step that takes longer than expected. */
  problems?: string;
  /** Edge of the screen where the bubble is a sheet. */
  sheet?: 'bottom' | 'top';
  title: string;
  total: number;
  /** Whether the guide waits for an event outside of ezRepo. */
  waitsForProgress?: boolean;
  /** Whether a click on the target continues the guide instead of the button. */
  waitsForTarget?: boolean;
}>();
const emit = defineEmits<{
  back: [];
  follow: [to: string];
  lastStep: [];
  next: [];
  skip: [];
  turnOff: [];
}>();

const { t } = useI18n();
const descriptionId = useId();
// The player places the bubble. The popover only provides the layer above an open dialog.
const reference = { getBoundingClientRect: () => new DOMRect() };
const content = computed(() => ({
  'aria-describedby': descriptionId,
  'aria-label': props.title,
  'data-guide-bubble': props.sheet ?? 'anchored',
  onCloseAutoFocus: (event: Event) => event.preventDefault(),
  onEscapeKeyDown: () => emit('skip'),
  onOpenAutoFocus: focusBubble,
  tabindex: -1,
}));

/** Focus the bubble itself, so that screen readers announce its title and text. */
function focusBubble(event: Event): void {
  event.preventDefault();
  findGuideBubble()?.focus({ preventScroll: true });
}
</script>
