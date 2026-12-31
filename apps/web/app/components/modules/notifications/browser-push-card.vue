<template>
  <UAlert
    v-if="push.error.value"
    class="mb-4"
    color="error"
    icon="i-lucide-circle-alert"
    variant="subtle"
    :title="t(push.error.value === 'BLOCKED' ? 'notifications.push.blocked' : 'notifications.push.error')"
  />
  <UCard data-guide="browser-push" :ui="{ body: 'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between' }">
    <div class="flex min-w-0 items-start gap-3">
      <UIcon class="mt-0.5 size-6 shrink-0 text-primary" name="i-lucide-monitor-smartphone" />
      <div class="min-w-0">
        <p class="font-semibold">{{ t('notifications.push.title') }}</p>
        <p class="text-sm wrap-anywhere text-muted" data-browser-push-state>{{ description }}</p>
        <p v-if="push.state.value === 'READY'" class="text-sm wrap-anywhere text-muted">
          {{ t('notifications.push.systemHint') }}
        </p>
        <ULink
          v-if="canConfigure"
          class="text-sm text-primary underline underline-offset-2"
          rel="noopener"
          target="_blank"
          :to="docsUrl('browserPush')"
        >
          {{ t('notifications.push.setUp') }}
        </ULink>
      </div>
    </div>
    <div class="flex items-center gap-2">
      <CommonDocsLink area="browserPush" />
      <UButton
        color="neutral"
        :disabled="push.state.value !== 'READY'"
        :icon="push.currentDeviceEnabled.value ? 'i-lucide-bell-off' : 'i-lucide-bell-ring'"
        :label="label"
        :loading="push.loading.value || push.state.value === 'LOADING'"
        @click="push.currentDeviceEnabled.value ? push.disable() : push.enable()"
      />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import type { useBrowserPush } from '~/composables/app/browser-push';
import { useAuthStore } from '~/store/auth';
import { docsUrl } from '~/util/docs-links';

const props = defineProps<{
  /** State and actions of the current browser, shared with the page. */
  push: ReturnType<typeof useBrowserPush>;
}>();

const { t } = useI18n();
const auth = useAuthStore();

/** Variables that the API needs for browser push. It does not start with only some of them. */
const variables = ['WEB_PUSH_VAPID_PUBLIC_KEY', 'WEB_PUSH_VAPID_PRIVATE_KEY', 'WEB_PUSH_VAPID_SUBJECT'].join(', ');
const canConfigure = computed(() => props.push.state.value === 'NOT_CONFIGURED' && auth.user?.role === 'SYSTEM_ADMIN');

const description = computed(() => {
  switch (props.push.state.value) {
    case 'LOADING':
    case 'READY':
      return t('notifications.push.description', { count: props.push.subscriptionCount.value });
    case 'NOT_CONFIGURED':
      return canConfigure.value
        ? t('notifications.push.states.NOT_CONFIGURED_ADMIN', { variables })
        : t('notifications.push.states.NOT_CONFIGURED');
    default:
      return t(`notifications.push.states.${props.push.state.value}`);
  }
});

const label = computed(() => {
  if (props.push.state.value !== 'READY' && props.push.state.value !== 'LOADING')
    return t('notifications.push.unavailable');
  return t(props.push.currentDeviceEnabled.value ? 'notifications.push.disable' : 'notifications.push.enable');
});
</script>
