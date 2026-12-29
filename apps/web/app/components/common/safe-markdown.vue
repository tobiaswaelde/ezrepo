<template>
  <div class="safe-markdown break-words text-sm leading-6" v-html="html" />
</template>

<script setup lang="ts">
import { defineProps } from 'vue';

import { renderSafeMarkdown } from '~/util/safe-markdown';

const props = defineProps<{ source: string }>();
const html = computed(() => renderSafeMarkdown(props.source));
</script>

<style scoped>
@reference '~/assets/css/main.css';

.safe-markdown {
  :deep(a) {
    @apply text-primary underline;
  }

  :deep(blockquote) {
    @apply mb-3 border-l-2 border-default pl-4;
  }

  :deep(code) {
    @apply rounded bg-muted px-1;
  }

  :deep(pre) {
    @apply mb-3 overflow-x-auto rounded bg-muted p-3;
  }

  :deep(p) {
    @apply mb-3;
  }

  :deep(:is(h1, h2, h3, h4, h5, h6)) {
    @apply mt-4 mb-2 font-semibold;
  }

  :deep(h1) {
    @apply text-xl;
  }

  :deep(h2) {
    @apply text-lg;
  }

  :deep(:is(ol, ul)) {
    @apply mb-3 pl-5;
  }

  :deep(ol) {
    @apply list-decimal;
  }

  :deep(ul) {
    @apply list-disc;
  }

  :deep(:is(li ol, li ul)) {
    @apply mb-0;
  }

  :deep(img) {
    @apply inline-block h-auto max-w-full;
  }

  :deep(hr) {
    @apply my-4 border-default;
  }

  :deep(table) {
    @apply mb-3 block max-w-full overflow-x-auto;
  }

  :deep(:is(td, th)) {
    @apply border border-default px-3 py-1.5;
  }

  :deep(details) {
    @apply mb-3 rounded-md border border-default px-3;
  }

  :deep(summary) {
    @apply -mx-3 min-h-11 cursor-pointer rounded-md px-3 py-2.5 font-medium select-none;
  }

  :deep(summary:hover) {
    @apply bg-elevated/50;
  }

  :deep(summary:focus-visible) {
    @apply outline-2 outline-primary;
  }

  :deep(details[open] > summary) {
    @apply mb-3;
  }
}
</style>
