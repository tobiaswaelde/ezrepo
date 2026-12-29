<template>
  <UModal
    v-model:open="open"
    :description="$t('notifications.channels.dialogDescription')"
    :dismissible="!submitting"
    :title="$t(channel ? 'notifications.channels.editTitle' : 'notifications.channels.createTitle')"
  >
    <template #body>
      <UAlert
        v-if="saveError"
        class="mb-4"
        color="error"
        icon="i-lucide-circle-alert"
        variant="subtle"
        :title="$t('notifications.channels.saveError')"
      />
      <UForm class="space-y-5" :state="form" @submit="save">
        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField :label="$t('notifications.fields.name')" required>
            <UInput v-model="form.name" class="w-full" />
          </UFormField>
          <UFormField :label="$t('notifications.fields.type')" required>
            <USelect v-model="form.type" class="w-full" :disabled="Boolean(channel)" :items="typeOptions" />
          </UFormField>
          <UFormField :label="$t('notifications.fields.enabled')">
            <USwitch v-model="form.enabled" />
          </UFormField>
        </div>

        <div class="grid gap-4 sm:grid-cols-2">
          <UFormField
            :help="$t('notifications.fields.deliveryModeHelp')"
            :label="$t('notifications.fields.deliveryMode')"
            required
          >
            <USelect v-model="form.deliveryMode" class="w-full" :items="deliveryModeOptions" />
          </UFormField>
          <UFormField
            v-if="form.deliveryMode !== 'IMMEDIATE'"
            :help="$t('notifications.fields.urgentSeverityHelp')"
            :label="$t('notifications.fields.urgentSeverity')"
            required
          >
            <USelect v-model="form.urgentSeverity" class="w-full" :items="urgentSeverityOptions" />
          </UFormField>
        </div>

        <UCheckbox
          v-if="channel && form.type !== 'BROWSER_PUSH'"
          v-model="replaceConfiguration"
          :label="$t('notifications.channels.replaceConfiguration')"
        />
        <UAlert
          v-if="channel && form.type !== 'BROWSER_PUSH' && !replaceConfiguration"
          color="neutral"
          variant="subtle"
          :description="$t('notifications.channels.secretPreserved')"
        />

        <div v-if="showConfiguration" class="space-y-4 rounded-lg border border-default p-4">
          <template v-if="form.type === 'EMAIL'">
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField :label="$t('notifications.fields.smtpHost')" required>
                <UInput v-model="form.smtpHost" class="w-full" placeholder="smtp.example.com" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.port')">
                <UInput v-model.number="form.port" class="w-full" type="number" min="1" max="65535" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.security')" required>
                <USelect v-model="form.security" class="w-full" :items="securityOptions" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.from')" required>
                <UInput v-model="form.from" class="w-full" type="email" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.username')">
                <UInput v-model="form.username" autocomplete="username" class="w-full" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.password')">
                <UInput v-model="form.password" autocomplete="new-password" class="w-full" type="password" />
              </UFormField>
            </div>
            <UFormField :label="$t('notifications.fields.recipients')" required>
              <UTextarea
                v-model="form.recipients"
                class="w-full"
                :placeholder="$t('notifications.fields.recipientsPlaceholder')"
              />
            </UFormField>
          </template>

          <template v-else-if="form.type === 'GOTIFY'">
            <UFormField :label="$t('notifications.fields.serverUrl')" required>
              <UInput v-model="form.serverUrl" class="w-full" type="url" placeholder="https://gotify.example.com" />
            </UFormField>
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField :label="$t('notifications.fields.applicationToken')" required>
                <UInput v-model="form.token" autocomplete="off" class="w-full" type="password" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.priority')">
                <USelect v-model="form.priority" class="w-full" :items="gotifyPriorityOptions" />
              </UFormField>
            </div>
          </template>

          <template v-else-if="form.type === 'NTFY'">
            <div class="grid gap-4 sm:grid-cols-2">
              <UFormField :label="$t('notifications.fields.serverUrl')">
                <UInput v-model="form.serverUrl" class="w-full" type="url" placeholder="https://ntfy.sh" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.topic')" required>
                <UInput v-model="form.topic" class="w-full" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.username')">
                <UInput v-model="form.username" autocomplete="username" class="w-full" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.password')">
                <UInput v-model="form.password" autocomplete="new-password" class="w-full" type="password" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.accessToken')">
                <UInput v-model="form.token" autocomplete="off" class="w-full" type="password" />
              </UFormField>
              <UFormField :label="$t('notifications.fields.priority')">
                <USelect v-model="form.ntfyPriority" class="w-full" :items="ntfyPriorityOptions" />
              </UFormField>
            </div>
          </template>

          <UFormField v-else-if="form.type === 'DISCORD'" :label="$t('notifications.fields.webhookUrl')" required>
            <UInput v-model="form.webhookUrl" autocomplete="off" class="w-full" type="url" />
          </UFormField>

          <div v-else-if="form.type === 'TELEGRAM'" class="grid gap-4 sm:grid-cols-2">
            <UFormField
              :help="$t('notifications.fields.botTokenHelp')"
              :label="$t('notifications.fields.botToken')"
              required
            >
              <UInput v-model="form.token" autocomplete="off" class="w-full" type="password" />
            </UFormField>
            <UFormField
              :help="$t('notifications.fields.chatIdHelp')"
              :label="$t('notifications.fields.chatId')"
              required
            >
              <UInput v-model="form.chatId" autocomplete="off" class="w-full" placeholder="-1001234567890" />
            </UFormField>
          </div>

          <UFormField
            v-else-if="form.type === 'CUSTOM_APPRISE'"
            :label="$t('notifications.fields.appriseUrl')"
            required
          >
            <UInput v-model="form.appriseUrl" autocomplete="off" class="w-full" type="password" />
          </UFormField>
        </div>

        <UAlert
          v-if="form.type === 'BROWSER_PUSH'"
          color="info"
          icon="i-lucide-monitor-smartphone"
          variant="subtle"
          :description="$t('notifications.channels.browserOwnerHint')"
        />
        <UFormField v-if="form.type === 'BROWSER_PUSH'" :label="$t('notifications.fields.browserRecipients')" required>
          <USelectMenu
            v-model="form.browserRecipientUserIds"
            multiple
            class="w-full"
            value-key="value"
            :items="userOptions"
          />
        </UFormField>

        <div class="space-y-3 rounded-lg border border-default p-4">
          <div>
            <h3 class="font-semibold">{{ $t('notifications.fields.events') }}</h3>
            <p class="text-sm text-muted">{{ $t('notifications.channels.eventsDescription') }}</p>
          </div>
          <div v-for="eventType in eventTypes" :key="eventType" class="space-y-3 rounded-md bg-elevated p-3">
            <UCheckbox v-model="eventStates[eventType].selected" :label="$t(`notifications.events.${eventType}`)" />
            <div v-if="eventStates[eventType].selected" class="grid gap-3 pl-7 sm:grid-cols-2">
              <UFormField :label="$t('notifications.fields.repositoryFilters')">
                <USelectMenu
                  v-model="eventStates[eventType].repositoryIds"
                  multiple
                  class="w-full"
                  value-key="value"
                  :items="repositoryOptions"
                  :placeholder="$t('notifications.fields.allRepositories')"
                />
              </UFormField>
              <UFormField
                v-if="eventType.startsWith('WORKFLOW_RUN_')"
                :label="$t('notifications.fields.workflowPatterns')"
              >
                <UInput
                  v-model="eventStates[eventType].workflowPatterns"
                  class="w-full"
                  placeholder="ci-*, release-*"
                />
              </UFormField>
            </div>
          </div>
        </div>

        <UAlert
          v-if="previewStatus"
          variant="subtle"
          :color="previewStatus === 'MATCHES' ? 'success' : previewStatus === 'NO_RESULTS' ? 'neutral' : 'warning'"
          :icon="previewStatus === 'MATCHES' ? 'i-lucide-circle-check' : 'i-lucide-triangle-alert'"
          :description="
            $t(`notifications.preview.${previewStatus}.description`, { count: preview?.matches.length ?? 0 })
          "
          :title="$t(`notifications.preview.${previewStatus}.title`)"
        />
        <ul v-if="preview?.matches.length" class="space-y-1 text-sm">
          <li v-for="match in preview.matches" :key="match.id" class="flex min-w-0 items-center gap-2">
            <UIcon class="size-4 shrink-0 text-muted" name="i-lucide-git-branch" aria-hidden="true" />
            <a
              class="truncate text-primary hover:underline"
              rel="noopener noreferrer"
              target="_blank"
              :href="match.url"
            >
              {{ match.repositoryOwner }}/{{ match.repositoryName }} · {{ match.workflowName }}
            </a>
            <span class="shrink-0 text-xs text-muted">{{ $t(`notifications.events.${match.eventType}`) }}</span>
          </li>
        </ul>

        <div class="flex justify-between gap-3 border-t border-default pt-4">
          <UButton
            type="button"
            color="neutral"
            variant="soft"
            :disabled="!canPreview"
            :label="$t('notifications.preview.action')"
            :loading="previewing"
            @click="runPreview"
          />
          <UButton type="submit" :disabled="!canSave" :label="$t('common.save')" :loading="submitting" />
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import { isAxiosError } from 'axios';
import { computed, reactive, ref, watch } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type {
  NotificationChannel,
  NotificationChannelConfiguration,
  NotificationChannelType,
  NotificationDeliveryMode,
  NotificationEventSubscription,
  NotificationEventType,
  NotificationRulePreview,
  NotificationUrgentSeverity,
} from '~/types/api/resources';

const props = defineProps<{
  browserPushAvailable: boolean;
  channel: NotificationChannel | null;
  repositories: Array<{ id: string; name: string; owner: string }>;
  users: Array<{ id: string; username: string }>;
}>();
const open = defineModel<boolean>('open', { required: true });
const emit = defineEmits<{ saved: [] }>();
const { t } = useI18n();
const api = useEzRepoApi();
const submitting = ref(false);
const saveError = ref(false);
const replaceConfiguration = ref(false);
const preview = ref<NotificationRulePreview | null>(null);
const previewStatus = ref<NotificationRulePreview['status'] | 'INSUFFICIENT_PERMISSION' | 'ERROR' | null>(null);
const previewing = ref(false);
const eventTypes: NotificationEventType[] = [
  'WORKFLOW_RUN_SUCCEEDED',
  'WORKFLOW_RUN_FAILED',
  'WORKFLOW_RUN_RECOVERED',
  'PULL_REQUEST_OPENED',
  'PULL_REQUEST_CLOSED',
  'PULL_REQUEST_REOPENED',
  'PULL_REQUEST_MERGED',
  'ISSUE_OPENED',
  'ISSUE_CLOSED',
  'ISSUE_REOPENED',
  'DEPENDENCY_ALERT_OPENED',
  'DEPENDENCY_ALERT_RESOLVED',
  'CODE_ALERT_OPENED',
  'CODE_ALERT_RESOLVED',
  'SECRET_ALERT_OPENED',
  'SECRET_ALERT_RESOLVED',
  'PACKAGE_UPDATE_AVAILABLE',
  'UPDATE_ACTION_REQUIRED',
  'UPDATE_COMPLETED',
  'WORK_ITEM_ACTION_REQUIRED',
  'WORK_ITEM_STATUS_CHANGED',
];
const eventStates = reactive(
  Object.fromEntries(
    eventTypes.map((eventType) => [
      eventType,
      { repositoryIds: [] as string[], selected: false, workflowPatterns: '' },
    ]),
  ) as Record<NotificationEventType, { repositoryIds: string[]; selected: boolean; workflowPatterns: string }>,
);
const form = reactive({
  appriseUrl: '',
  browserRecipientUserIds: [] as string[],
  chatId: '',
  deliveryMode: 'IMMEDIATE' as NotificationDeliveryMode,
  enabled: true,
  from: '',
  name: '',
  ntfyPriority: 'default' as 'min' | 'low' | 'default' | 'high' | 'max',
  password: '',
  port: 587,
  priority: 'normal' as 'low' | 'moderate' | 'normal' | 'high',
  recipients: '',
  security: 'STARTTLS' as 'NONE' | 'STARTTLS' | 'TLS',
  serverUrl: '',
  smtpHost: '',
  token: '',
  topic: '',
  type: 'EMAIL' as NotificationChannelType,
  urgentSeverity: 'HIGH' as NotificationUrgentSeverity | 'NONE',
  username: '',
  webhookUrl: '',
});
const repositoryOptions = computed(() =>
  props.repositories.map((repository) => ({ label: `${repository.owner}/${repository.name}`, value: repository.id })),
);
const userOptions = computed(() => props.users.map((user) => ({ label: `@${user.username}`, value: user.id })));
const typeOptions = computed(() =>
  (
    ['EMAIL', 'GOTIFY', 'NTFY', 'DISCORD', 'TELEGRAM', 'BROWSER_PUSH', 'CUSTOM_APPRISE'] as NotificationChannelType[]
  ).map((value) => ({
    disabled: value === 'BROWSER_PUSH' && !props.browserPushAvailable,
    label: t(`notifications.channelTypes.${value}`),
    value,
  })),
);
const deliveryModeOptions = computed(() =>
  (['IMMEDIATE', 'HOURLY', 'DAILY'] as const).map((value) => ({
    label: t(`notifications.deliveryModes.${value}`),
    value,
  })),
);
const urgentSeverityOptions = computed(() =>
  (['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'NONE'] as const).map((value) => ({
    label: t(`notifications.urgentSeverities.${value}`),
    value,
  })),
);
const securityOptions = computed(() =>
  (['NONE', 'STARTTLS', 'TLS'] as const).map((value) => ({ label: t(`notifications.security.${value}`), value })),
);
const gotifyPriorityOptions = ['low', 'moderate', 'normal', 'high'];
const ntfyPriorityOptions = ['min', 'low', 'default', 'high', 'max'];
const showConfiguration = computed(
  () => form.type !== 'BROWSER_PUSH' && (!props.channel || replaceConfiguration.value),
);
const canSave = computed(
  () =>
    form.name.trim().length > 0 &&
    eventTypes.some((eventType) => eventStates[eventType].selected) &&
    (form.type !== 'BROWSER_PUSH' || form.browserRecipientUserIds.length > 0),
);
const canPreview = computed(() =>
  eventTypes.some((eventType) => eventType.startsWith('WORKFLOW_RUN_') && eventStates[eventType].selected),
);

watch(open, (isOpen) => {
  if (!isOpen) return;
  Object.assign(form, {
    appriseUrl: '',
    browserRecipientUserIds: props.channel?.browserRecipients.map(({ id }) => id) ?? [],
    chatId: '',
    deliveryMode: props.channel?.deliveryMode ?? 'IMMEDIATE',
    enabled: props.channel?.enabled ?? true,
    from: '',
    name: props.channel?.name ?? '',
    ntfyPriority: 'default',
    password: '',
    port: 587,
    priority: 'normal',
    recipients: '',
    security: 'STARTTLS',
    serverUrl: '',
    smtpHost: '',
    token: '',
    topic: '',
    type: props.channel?.type ?? 'EMAIL',
    urgentSeverity: props.channel ? (props.channel.urgentSeverity ?? 'NONE') : 'HIGH',
    username: '',
    webhookUrl: '',
  });
  for (const eventType of eventTypes) {
    const subscription = props.channel?.eventSubscriptions.find((item) => item.eventType === eventType);
    Object.assign(eventStates[eventType], {
      repositoryIds: subscription?.repositoryIds ?? [],
      selected: Boolean(subscription),
      workflowPatterns: subscription?.workflowPatterns.join(', ') ?? '',
    });
  }
  replaceConfiguration.value = false;
  preview.value = null;
  previewStatus.value = null;
  saveError.value = false;
});

watch(
  eventStates,
  () => {
    preview.value = null;
    previewStatus.value = null;
  },
  { deep: true },
);

function eventSubscriptions(): NotificationEventSubscription[] {
  return eventTypes
    .filter((eventType) => eventStates[eventType].selected)
    .map((eventType) => ({
      eventType,
      repositoryIds: eventStates[eventType].repositoryIds,
      workflowPatterns: eventType.startsWith('WORKFLOW_RUN_')
        ? eventStates[eventType].workflowPatterns
            .split(',')
            .map((value) => value.trim())
            .filter(Boolean)
        : [],
    }));
}

async function runPreview(): Promise<void> {
  previewing.value = true;
  preview.value = null;
  previewStatus.value = null;
  try {
    preview.value = (await api.notificationChannels.preview(eventSubscriptions())).data;
    previewStatus.value = preview.value.status;
  } catch (error) {
    previewStatus.value = isAxiosError(error) && error.response?.status === 403 ? 'INSUFFICIENT_PERMISSION' : 'ERROR';
  } finally {
    previewing.value = false;
  }
}

function configuration(): NotificationChannelConfiguration | undefined {
  if (!showConfiguration.value) return undefined;
  if (form.type === 'EMAIL') {
    return {
      from: form.from.trim(),
      password: form.password || undefined,
      port: form.port || undefined,
      recipients: form.recipients
        .split(/[\n,;]/)
        .map((value) => value.trim())
        .filter(Boolean),
      security: form.security,
      smtpHost: form.smtpHost.trim(),
      username: form.username.trim() || undefined,
    };
  }
  if (form.type === 'GOTIFY') return { priority: form.priority, serverUrl: form.serverUrl.trim(), token: form.token };
  if (form.type === 'NTFY') {
    return {
      password: form.password || undefined,
      priority: form.ntfyPriority,
      serverUrl: form.serverUrl.trim() || undefined,
      token: form.token || undefined,
      topic: form.topic.trim(),
      username: form.username.trim() || undefined,
    };
  }
  if (form.type === 'DISCORD') return { webhookUrl: form.webhookUrl.trim() };
  if (form.type === 'TELEGRAM') return { botToken: form.token.trim(), chatId: form.chatId.trim() };
  if (form.type === 'CUSTOM_APPRISE') return { url: form.appriseUrl.trim() };
  return undefined;
}

async function save(): Promise<void> {
  submitting.value = true;
  saveError.value = false;
  try {
    const subscriptions = eventSubscriptions();
    const urgentSeverity = form.urgentSeverity === 'NONE' ? null : form.urgentSeverity;
    if (props.channel) {
      await api.notificationChannels.update(props.channel.id, {
        browserRecipientUserIds: form.type === 'BROWSER_PUSH' ? form.browserRecipientUserIds : [],
        configuration: configuration(),
        deliveryMode: form.deliveryMode,
        enabled: form.enabled,
        eventSubscriptions: subscriptions,
        name: form.name.trim(),
        urgentSeverity,
      });
    } else {
      await api.notificationChannels.create({
        browserRecipientUserIds: form.type === 'BROWSER_PUSH' ? form.browserRecipientUserIds : [],
        configuration: configuration(),
        deliveryMode: form.deliveryMode,
        enabled: form.enabled,
        eventSubscriptions: subscriptions,
        name: form.name.trim(),
        type: form.type,
        urgentSeverity,
      });
    }
    open.value = false;
    emit('saved');
  } catch {
    saveError.value = true;
  } finally {
    submitting.value = false;
  }
}
</script>
