<template>
  <!-- The dimmed areas are above an open dialog, but they must not close it. -->
  <div aria-hidden="true" data-guide-spotlight>
    <div
      v-if="rect"
      class="pointer-events-none fixed rounded-lg shadow-[0_0_0_200vmax_rgb(0_0_0/0.55)] ring-4 ring-primary/70"
      data-guide-highlight
      :style="toStyle(rect)"
    />
    <div v-else class="pointer-events-none fixed inset-0 bg-black/55" />
    <div
      v-for="(area, index) in dimmedAreas"
      :key="index"
      class="pointer-events-auto fixed"
      data-guide-dimmed
      :style="toStyle(area)"
      @click.stop
      @mousedown.prevent.stop
      @pointerdown.stop
    />
  </div>
</template>

<script setup lang="ts">
import { computed, defineProps } from 'vue';

import type { GuideRect, GuideSize } from '~/util/guide-geometry';

const props = defineProps<{
  /** Area that stays bright and usable. Without it, the complete page is dimmed. */
  rect?: GuideRect;
  viewport: GuideSize;
}>();

/** Four areas around the target, so that only the target can be used. */
const dimmedAreas = computed<GuideRect[]>(() => {
  const { height, width } = props.viewport;
  if (!props.rect) return [{ height, left: 0, top: 0, width }];
  const { rect } = props;
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  return [
    { height: rect.top, left: 0, top: 0, width },
    { height: Math.max(height - bottom, 0), left: 0, top: bottom, width },
    { height: rect.height, left: 0, top: rect.top, width: rect.left },
    { height: rect.height, left: right, top: rect.top, width: Math.max(width - right, 0) },
  ];
});

/** Convert an area to a style. */
function toStyle(area: GuideRect): Record<string, string> {
  return Object.fromEntries(Object.entries(area).map(([name, value]) => [name, `${value}px`]));
}
</script>
