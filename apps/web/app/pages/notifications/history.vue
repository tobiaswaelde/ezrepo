<template>
  <div class="flex min-h-0 flex-1 flex-col">
    <div class="flex flex-wrap items-center justify-end gap-2 border-b border-default p-3 sm:px-4">
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
    </div>
    <CommonDataTable
      flexible-column="subjectTitle"
      :empty="$t('notifications.historyView.empty')"
      :label="$t('notifications.tabs.history')"
      :table="table"
    >
      <template #createdAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm">{{ formatDateTime(item.createdAt) }}</span>
      </template>
      <template #kind-cell="{ item }">
        <UBadge color="neutral" variant="outline">{{ $t(`notifications.deliveryKinds.${item.kind}`) }}</UBadge>
      </template>
      <template #eventType-cell="{ item }">
        <span>{{ item.eventType ? $t(`notifications.events.${item.eventType}`) : '—' }}</span>
      </template>
      <template #repositoryName-cell="{ item }">
        <span v-if="item.repositoryName" class="font-medium">{{ item.repositoryOwner }}/{{ item.repositoryName }}</span>
        <span v-else>—</span>
      </template>
      <template #subjectTitle-cell="{ item }">
        <UButton
          v-if="item.subjectUrl"
          color="neutral"
          trailing-icon="i-lucide-external-link"
          variant="link"
          target="_blank"
          :label="item.subjectTitle ?? '—'"
          :to="item.subjectUrl"
        />
        <span v-else>{{ item.subjectTitle ?? '—' }}</span>
      </template>
      <template #status-cell="{ item }">
        <UBadge variant="subtle" :color="statusColor(item.status)">
          {{ $t(`notificationDeliveryStatus.${item.status}`) }}
        </UBadge>
      </template>
      <template #dueAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">
          {{ item.dueAt ? formatDateTime(item.dueAt) : '—' }}
        </span>
      </template>
      <template #attempts-cell="{ item }">
        <span class="tabular-nums">{{ item.attempts.length }}</span>
      </template>
      <template #nextAttemptAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">
          {{ item.nextAttemptAt ? formatDateTime(item.nextAttemptAt) : '—' }}
        </span>
      </template>
      <template #finalError-cell="{ item }">
        <span class="line-clamp-2 max-w-72 text-sm text-error">
          {{ item.finalError ? formatNotificationError(item.finalError) : '—' }}
        </span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end">
          <UButton
            color="neutral"
            icon="i-lucide-eye"
            variant="ghost"
            :aria-label="$t('notifications.historyView.details')"
            @click="openDetails(item)"
          />
        </div>
      </template>
    </CommonDataTable>
    <ModulesNotificationsDeliveryDetailsDialog v-model:open="detailsOpen" :delivery="selectedDelivery" />
  </div>
</template>

<script setup lang="ts">
import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { computed, onMounted, ref } from 'vue';
import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useNotificationError } from '~/composables/app/notification-error';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useDateTime } from '~/composables/use-date-time';
import type { NotificationDelivery, NotificationDeliveryStatus } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

definePageMeta({ middleware: 'admin' });

type DeliveryRow = NotificationDelivery & Record<string, unknown>;
type DeliveryColumn = ColumnDefinition<DeliveryRow> & { header: string; id: string };
const { t } = useI18n();
const { formatDateTime } = useDateTime();
const { formatNotificationError } = useNotificationError();
const { enumField } = useTableGroups();
const detailsOpen = ref(false);
const selectedDelivery = ref<NotificationDelivery | null>(null);
const columnDefinition = computed<DeliveryColumn[]>(() => [
  { accessorKey: 'createdAt', header: t('notifications.columns.createdAt'), id: 'createdAt' },
  { accessorKey: 'kind', header: t('notifications.columns.kind'), id: 'kind' },
  { accessorKey: 'eventType', header: t('notifications.columns.event'), id: 'eventType' },
  { accessorKey: 'repositoryName', header: t('notifications.columns.repository'), id: 'repositoryName' },
  { accessorKey: 'subjectTitle', header: t('notifications.columns.subject'), id: 'subjectTitle' },
  { accessorKey: 'notificationChannelName', header: t('notifications.columns.channel'), id: 'notificationChannelName' },
  { accessorKey: 'status', header: t('notifications.columns.status'), id: 'status' },
  { accessorKey: 'dueAt', header: t('notifications.columns.digest'), id: 'dueAt' },
  { header: t('notifications.columns.attempts'), id: 'attempts' },
  { accessorKey: 'nextAttemptAt', header: t('notifications.columns.nextAttempt'), id: 'nextAttemptAt' },
  { accessorKey: 'finalError', header: t('notifications.columns.error'), id: 'finalError' },
  { enableHiding: false, header: t('notifications.columns.actions'), id: 'actions' },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('notifications.columns.createdAt'), value: 'createdAt' },
  { label: t('notifications.columns.kind'), value: 'kind' },
  { label: t('notifications.columns.status'), value: 'status' },
  { label: t('notifications.columns.digest'), value: 'dueAt' },
  { label: t('notifications.columns.nextAttempt'), value: 'nextAttemptAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('notifications.columns.kind'),
    type: FilterFieldType.Enum,
    value: 'kind',
    values: ['EVENT', 'TEST'].map((value) => ({ label: t(`notifications.deliveryKinds.${value}`), value })),
  },
  {
    label: t('notifications.columns.status'),
    type: FilterFieldType.Enum,
    value: 'status',
    values: ['PENDING', 'DELIVERED', 'FAILED'].map((value) => ({
      label: t(`notificationDeliveryStatus.${value}`),
      value,
    })),
  },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  enumField('status', t('notifications.columns.status'), 'notificationDeliveryStatus'),
  enumField('kind', t('notifications.columns.kind'), 'notifications.deliveryKinds'),
  enumField('eventType', t('notifications.columns.event'), 'notifications.events', t('tableGroups.without.event')),
  {
    empty: t('tableGroups.without.channel'),
    label: t('notifications.columns.channel'),
    value: 'notificationChannelId',
  },
  { empty: t('tableGroups.without.repository'), label: t('notifications.columns.repository'), value: 'repositoryId' },
  {
    empty: t('tableGroups.without.user'),
    label: t('notifications.historyView.requestedBy'),
    value: 'requestedByUserId',
  },
]);
const table = useDataTable<DeliveryRow>({
  columnDefinition,
  defaultItemsPerPage: 10,
  endpoint: 'notification-deliveries/query',
  groupFields,
  name: 'notification-deliveries',
  staticFields: [
    'id',
    'kind',
    'eventType',
    'notificationChannelId',
    'notificationChannelName',
    'notificationChannelType',
    'repositoryId',
    'repositoryOwner',
    'repositoryName',
    'subjectKind',
    'subjectTitle',
    'subjectUrl',
    'dueAt',
    'attempts',
    'status',
    'finalError',
  ],
});
const { error: tableError } = table;
function statusColor(status: NotificationDeliveryStatus): 'info' | 'success' | 'error' {
  return status === 'DELIVERED' ? 'success' : status === 'FAILED' ? 'error' : 'info';
}
function openDetails(delivery: NotificationDelivery): void {
  selectedDelivery.value = delivery;
  detailsOpen.value = true;
}
usePageErrors([
  {
    failed: () => Boolean(tableError.value),
    label: () => t('notifications.tabs.history'),
    retry: table.refresh,
  },
]);
onMounted(() => void table.initialize());
</script>
