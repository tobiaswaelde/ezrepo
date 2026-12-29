<template>
  <UTooltip :text="label">
    <UButton
      class="shrink-0"
      color="neutral"
      icon="i-tabler-book-2"
      rel="noopener"
      target="_blank"
      variant="ghost"
      :aria-label="label"
      :to="docsUrl(area)"
    />
  </UTooltip>
</template>

<script setup lang="ts">
import { docsUrl, type DocsArea } from '~/util/docs-links';

const props = defineProps<{
  /** Area whose section in the documentation opens in a new tab. */
  area: Exclude<DocsArea, 'databaseUpdate'>;
}>();

const { t } = useI18n();
const label = computed(() => t('docs.open', { area: t(`docs.areas.${props.area}`) }));
</script>
