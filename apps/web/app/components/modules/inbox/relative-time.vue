<template>
  <time :datetime="value" :title="formatDateTime(value)">{{ formatRelativeTime(value, locale) }}</time>
</template>

<script setup lang="ts">
import { useDateTime } from '~/composables/use-date-time';
import type { ApiTimestamp } from '~/types/api/resources';
import { formatRelativeTime } from '~/util/relative-time';

defineProps<{ value: ApiTimestamp }>();
const { locale } = useI18n();
const { formatDateTime } = useDateTime();
</script>
