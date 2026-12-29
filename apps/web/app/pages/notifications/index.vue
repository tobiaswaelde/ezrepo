<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="border-b border-default p-4 sm:px-6">
      <UAlert
        v-if="push.error.value"
        class="mb-4"
        color="error"
        icon="i-lucide-circle-alert"
        variant="subtle"
        :title="$t('notifications.push.error')"
      />
      <UCard
        data-guide="browser-push"
        :ui="{ body: 'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between' }"
      >
        <div class="flex min-w-0 items-start gap-3">
          <UIcon class="mt-0.5 size-6 shrink-0 text-primary" name="i-lucide-monitor-smartphone" />
          <div>
            <p class="font-semibold">{{ $t('notifications.push.title') }}</p>
            <p class="text-sm text-muted">
              {{
                $t('notifications.push.description', {
                  count: push.subscriptionCount.value,
                })
              }}
            </p>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <CommonDocsLink area="browserPush" />
          <UButton
            color="neutral"
            :disabled="!push.supported.value || !push.available.value"
            :icon="push.currentDeviceEnabled.value ? 'i-lucide-bell-off' : 'i-lucide-bell-ring'"
            :label="
              !push.available.value
                ? $t('notifications.push.unavailable')
                : push.currentDeviceEnabled.value
                  ? $t('notifications.push.disable')
                  : $t('notifications.push.enable')
            "
            :loading="push.loading.value"
            @click="push.currentDeviceEnabled.value ? push.disable() : push.enable()"
          />
        </div>
      </UCard>
    </div>

    <div class="flex flex-wrap items-center justify-end gap-2 border-b border-default p-3 sm:px-4">
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
      <CommonDocsLink area="notificationChannels" />
      <UButton
        v-if="auth.user?.role === 'SYSTEM_ADMIN'"
        data-guide="channel-add"
        icon="i-lucide-plus"
        :label="$t('notifications.channels.add')"
        @click="openCreate"
      />
    </div>

    <CommonDataTable
      flexible-column="name"
      :empty="$t('notifications.channels.empty')"
      :label="$t('notifications.title')"
      :table="table"
    >
      <template #type-cell="{ item }">
        <UBadge color="neutral" variant="subtle">{{ typeLabel(item.type) }}</UBadge>
      </template>
      <template #urlScheme-cell="{ item }">
        <span class="text-sm text-muted">
          {{
            item.browserRecipients.length > 0
              ? item.browserRecipients.map(({ username }) => `@${username}`).join(', ')
              : item.urlScheme
          }}
        </span>
      </template>
      <template #deliveryMode-cell="{ item }">
        <span class="whitespace-nowrap text-sm">
          {{ $t(`notifications.deliveryModes.${item.deliveryMode}`) }}
        </span>
      </template>
      <template #eventSubscriptions-cell="{ item }">
        <div class="flex max-w-96 flex-wrap gap-1">
          <UBadge v-for="event in item.eventSubscriptions" :key="event.eventType" color="neutral" variant="outline">
            {{ $t(`notifications.events.${event.eventType}`) }}
          </UBadge>
        </div>
      </template>
      <template #enabled-cell="{ item }">
        <UBadge variant="subtle" :color="item.enabled ? 'success' : 'neutral'">
          {{ item.enabled ? $t('notifications.enabled') : $t('notifications.disabled') }}
        </UBadge>
      </template>
      <template #updatedAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatDateTime(item.updatedAt) }}</span>
      </template>
      <template #actions-cell="{ item }">
        <div v-if="item.canManage" class="flex justify-end gap-1">
          <UButton
            color="neutral"
            icon="i-lucide-send"
            variant="ghost"
            :aria-label="$t('notifications.channels.test')"
            :disabled="isPending(item.id) || !canTest()"
            :loading="isPending(`test:${item.id}`)"
            @click="testChannel(item)"
          />
          <UButton
            color="neutral"
            icon="i-lucide-pencil"
            variant="ghost"
            :aria-label="$t('notifications.channels.edit')"
            :disabled="isPending(item.id)"
            @click="openEdit(item)"
          />
          <UButton
            color="neutral"
            variant="ghost"
            :aria-label="item.enabled ? $t('notifications.channels.disable') : $t('notifications.channels.enable')"
            :icon="item.enabled ? 'i-lucide-pause' : 'i-lucide-play'"
            :loading="isPending(`toggle:${item.id}`)"
            @click="toggle(item)"
          />
          <UButton
            color="error"
            icon="i-lucide-trash-2"
            variant="ghost"
            :aria-label="$t('notifications.channels.delete')"
            :loading="isPending(`delete:${item.id}`)"
            @click="remove(item.id)"
          />
        </div>
      </template>
    </CommonDataTable>

    <ModulesNotificationsChannelDialog
      v-model:open="dialogOpen"
      :channel="selectedChannel"
      :browser-push-available="push.available.value"
      :repositories="manageableRepositories"
      :users="users"
      @saved="handleSaved"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useBrowserPush } from '~/composables/app/browser-push';
import { usePageErrors } from '~/composables/app/page-errors';
import { addDialogName, useQueryDialog } from '~/composables/app/query-dialog';
import { useTableGroups } from '~/composables/app/table-groups';
import { useDateTime } from '~/composables/use-date-time';
import { usePendingActions } from '~/composables/use-pending-actions';
import { useAuthStore } from '~/store/auth';
import type { NotificationChannel, NotificationChannelType } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type ChannelRow = NotificationChannel & Record<string, unknown>;
type ChannelColumn = ColumnDefinition<ChannelRow> & { header: string; id: string };

const { t } = useI18n();
const toast = useToast();
const api = useEzRepoApi();
const auth = useAuthStore();
const push = useBrowserPush();
const { formatDateTime } = useDateTime();
const { enumField } = useTableGroups();
const { isPending, run: runPendingAction } = usePendingActions();
const dialogOpen = useQueryDialog(addDialogName, {
  allowed: () => auth.user?.role === 'SYSTEM_ADMIN',
  onOpen: () => {
    selectedChannel.value = null;
  },
});
const selectedChannel = ref<NotificationChannel | null>(null);
const manageableRepositories = ref<Array<{ id: string; name: string; owner: string }>>([]);
const users = ref<Array<{ id: string; username: string }>>([]);
const channelTypes: NotificationChannelType[] = [
  'EMAIL',
  'GOTIFY',
  'NTFY',
  'DISCORD',
  'TELEGRAM',
  'CUSTOM_APPRISE',
  'BROWSER_PUSH',
];
const columnDefinition = computed<ChannelColumn[]>(() => [
  { accessorKey: 'name', header: t('notifications.columns.name'), id: 'name' },
  { accessorKey: 'type', header: t('notifications.columns.type'), id: 'type' },
  { header: t('notifications.columns.target'), id: 'urlScheme' },
  { accessorKey: 'deliveryMode', header: t('notifications.columns.deliveryMode'), id: 'deliveryMode' },
  { header: t('notifications.columns.events'), id: 'eventSubscriptions', width: 300 },
  { accessorKey: 'enabled', header: t('notifications.columns.status'), id: 'enabled' },
  { accessorKey: 'updatedAt', header: t('notifications.columns.updatedAt'), id: 'updatedAt' },
  { enableHiding: false, header: t('notifications.columns.actions'), id: 'actions', width: 200 },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('notifications.columns.name'), value: 'name' },
  { label: t('notifications.columns.type'), value: 'type' },
  { label: t('notifications.columns.status'), value: 'enabled' },
  { label: t('notifications.columns.updatedAt'), value: 'updatedAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('notifications.columns.type'),
    type: FilterFieldType.Enum,
    value: 'type',
    values: channelTypes.map((value) => ({ label: typeLabel(value), value })),
  },
  { label: t('notifications.columns.status'), type: FilterFieldType.Boolean, value: 'enabled' },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  enumField('type', t('notifications.columns.type'), 'notifications.channelTypes'),
  {
    format: (value) => t(value ? 'notifications.enabled' : 'notifications.disabled'),
    label: t('notifications.columns.status'),
    value: 'enabled',
  },
  enumField('deliveryMode', t('notifications.columns.deliveryMode'), 'notifications.deliveryModes'),
  enumField('urgentSeverity', t('notifications.fields.urgentSeverity'), 'notifications.urgentSeverities'),
]);
const table = useDataTable<ChannelRow>({
  columnDefinition,
  defaultItemsPerPage: 10,
  endpoint: 'notification-channels/query',
  groupFields,
  name: 'notification-channels',
  staticFields: [
    'id',
    'type',
    'urlScheme',
    'browserRecipients',
    'deliveryMode',
    'urgentSeverity',
    'eventSubscriptions',
    'enabled',
    'canManage',
  ],
});
const { error: tableError } = table;

function typeLabel(type: NotificationChannelType): string {
  return t(`notifications.channelTypes.${type}`);
}

function canTest(): boolean {
  return auth.user?.role === 'SYSTEM_ADMIN';
}

function openCreate(): void {
  selectedChannel.value = null;
  dialogOpen.value = true;
}

function openEdit(channel: NotificationChannel): void {
  selectedChannel.value = channel;
  dialogOpen.value = true;
}

async function handleSaved(): Promise<void> {
  await table.reload();
}

async function toggle(channel: NotificationChannel): Promise<void> {
  await runPendingAction(`toggle:${channel.id}`, async () => {
    await api.notificationChannels.update(channel.id, { enabled: !channel.enabled });
    await table.reload();
  });
}

async function remove(id: string): Promise<void> {
  await runPendingAction(`delete:${id}`, async () => {
    await api.notificationChannels.delete(id);
    await table.reload();
  });
}

async function testChannel(channel: NotificationChannel): Promise<void> {
  await runPendingAction(`test:${channel.id}`, async () => {
    const { data } = await api.notificationChannels.test(channel.id);
    toast.add({
      color: data.status === 'DELIVERED' ? 'success' : 'error',
      title: t(
        data.status === 'DELIVERED' ? 'notifications.channels.testSuccess' : 'notifications.channels.testFailure',
      ),
    });
  });
}

/** Load the recipients and repositories that administrators can select for a channel. */
async function loadChannelOptions(): Promise<void> {
  if (auth.user?.role !== 'SYSTEM_ADMIN') return;
  try {
    const [repositories, accounts] = await Promise.all([
      api.notificationChannels.manageableRepositories(),
      api.users.list(),
    ]);
    manageableRepositories.value = repositories.data;
    users.value = accounts.data.items.map(({ id, username }) => ({ id, username }));
    channelOptionsError.value = false;
  } catch {
    channelOptionsError.value = true;
  }
}

const channelOptionsError = ref(false);
usePageErrors([
  { failed: () => Boolean(tableError.value), label: () => t('notifications.title'), retry: table.refresh },
  { failed: push.loadError, label: () => t('notifications.push.title'), retry: push.refresh },
  { failed: channelOptionsError, label: () => t('pageErrors.parts.channelOptions'), retry: loadChannelOptions },
]);
onMounted(async () => {
  await Promise.all([table.initialize(), push.refresh(), loadChannelOptions()]);
});
</script>
