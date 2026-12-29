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
      <div class="space-y-4 p-4">
        <div class="space-y-1.5">
          <div class="flex items-start justify-between gap-3">
            <h2 class="font-semibold text-highlighted">{{ title }}</h2>
            <span class="shrink-0 pt-0.5 text-xs text-muted">{{ t('guides.progress', { current, total }) }}</span>
          </div>
          <div :id="descriptionId" class="space-y-1.5 text-sm text-toned">
            <p>{{ description }}</p>
            <p v-if="waitsForTarget" class="font-medium text-highlighted">{{ t('guides.selectTarget') }}</p>
          </div>
        </div>
        <CommonDocsLink v-if="docs" :area="docs" />
        <UButton
          v-if="offersToTurnOff"
          class="-mx-2.5"
          color="neutral"
          size="sm"
          variant="link"
          :label="t('guides.turnOff')"
          @click="emit('turnOff')"
        />
        <div class="flex items-center gap-2">
          <UButton color="neutral" size="sm" variant="ghost" :label="t('guides.skip')" @click="emit('skip')" />
          <span class="flex-1" />
          <UButton
            v-if="current > 1"
            color="neutral"
            size="sm"
            variant="soft"
            :label="t('guides.back')"
            @click="emit('back')"
          />
          <UButton
            v-if="!waitsForTarget"
            size="sm"
            :label="current < total ? t('guides.next') : t('guides.finish')"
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
  current: number;
  description: string;
  docs?: Exclude<DocsArea, 'databaseUpdate'>;
  offersToTurnOff?: boolean;
  /** Edge of the screen where the bubble is a sheet. */
  sheet?: 'bottom' | 'top';
  title: string;
  total: number;
  /** Whether a click on the target continues the guide instead of the button. */
  waitsForTarget?: boolean;
}>();
const emit = defineEmits<{
  back: [];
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
