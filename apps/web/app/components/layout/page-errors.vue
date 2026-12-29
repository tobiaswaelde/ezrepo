<template>
  <UAlert
    v-if="labels.length > 0 && !isDatabaseOutdated"
    color="error"
    data-page-error
    icon="i-lucide-circle-alert"
    role="alert"
    variant="subtle"
    :title="message ?? t('pageErrors.title', { parts: labels.join(', ') })"
    :ui="{ title: 'wrap-anywhere' }"
  >
    <template v-if="canRetry" #actions>
      <UButton
        color="error"
        size="xs"
        variant="soft"
        :label="t('pageErrors.retry')"
        :loading="retrying"
        @click="retry"
      />
    </template>
  </UAlert>
</template>

<script setup lang="ts">
import { isDatabaseOutdated } from '~/composables/app/database-schema';
import { usePageErrorScope, type PageErrorScope } from '~/composables/app/page-errors';

const props = defineProps<{
  /** Messages to show. Only needed by the component that provides the scope. */
  scope?: PageErrorScope;
}>();
const { t } = useI18n();
const { canRetry, labels, message, retry, retrying } = props.scope ?? usePageErrorScope();
</script>
