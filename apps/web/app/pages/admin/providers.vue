<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-plug-zap', label: $t('layout.providers') },
    ]"
    :description="$t('providers.description')"
    :padded="false"
    :title="$t('providers.title')"
  >
    <template #actions>
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
      <CommonDocsLink area="providerAccounts" />
      <UButton data-guide="provider-add" icon="i-lucide-plus" :aria-label="$t('providers.add')" @click="openAddDialog">
        <span class="hidden sm:inline">{{ $t('providers.add') }}</span>
      </UButton>
    </template>

    <template #alerts>
      <UAlert
        v-if="oauthStatus === 'connected'"
        color="success"
        icon="i-lucide-circle-check"
        variant="subtle"
        :title="$t('providers.oauthConnected')"
      />
      <UAlert
        v-else-if="oauthStatus === 'failed'"
        color="error"
        icon="i-lucide-circle-alert"
        variant="subtle"
        :title="$t('providers.oauthError')"
      />
    </template>

    <CommonDataTable
      flexible-column="displayName"
      :empty="$t('providers.empty')"
      :label="$t('providers.title')"
      :table="table"
    >
      <template #providerType-cell="{ item }">
        <EnumsProviderTypeBadge variant="subtle" :value="item.providerType" />
      </template>
      <template #baseUrl-cell="{ item }">
        <span class="break-all text-sm text-muted">{{ item.baseUrl ?? $t('providers.defaultUrl') }}</span>
      </template>
      <template #enabled-cell="{ item }">
        <UBadge variant="subtle" :color="item.enabled ? 'success' : 'neutral'">
          {{ item.enabled ? $t('providers.enabled') : $t('providers.disabled') }}
        </UBadge>
      </template>
      <template #lastSyncAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatLastSync(item.lastSyncAt) }}</span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end gap-1">
          <UTooltip :text="item.enabled ? $t('providers.disable') : $t('providers.enable')">
            <span class="inline-flex">
              <UButton
                color="neutral"
                variant="ghost"
                :aria-label="item.enabled ? $t('providers.disable') : $t('providers.enable')"
                :disabled="isProviderPending(item.id)"
                :icon="item.enabled ? 'i-lucide-pause' : 'i-lucide-play'"
                :loading="isPending(providerActionKey('toggle', item.id))"
                @click="toggle(item)"
              />
            </span>
          </UTooltip>
          <UTooltip :text="$t('providers.delete')">
            <span class="inline-flex">
              <UButton
                color="error"
                icon="i-lucide-trash-2"
                variant="ghost"
                :aria-label="$t('providers.delete')"
                :disabled="isProviderPending(item.id)"
                :loading="isPending(providerActionKey('delete', item.id))"
                @click="remove(item.id)"
              />
            </span>
          </UTooltip>
        </div>
      </template>
    </CommonDataTable>
    <ModulesProvidersAddDialog v-model:open="dialogOpen" @created="handleProviderCreated" />
  </LayoutPage>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';

import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { addDialogName, useQueryDialog } from '~/composables/app/query-dialog';
import { useProviderType } from '~/composables/enums/provider-type';
import { useDateTime } from '~/composables/use-date-time';
import { usePendingActions } from '~/composables/use-pending-actions';
import { useAuthStore } from '~/store/auth';
import { providerTypes, type ProviderAccount, type ProviderType } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';

type ProviderAccountRow = ProviderAccount & Record<string, unknown>;
type ProviderTableColumn = ColumnDefinition<ProviderAccountRow> & { header: string; id: string };

definePageMeta({ fullWidth: true, middleware: 'admin' });

const { t } = useI18n();
const { formatDateTime } = useDateTime();
const api = useEzRepoApi();
const auth = useAuthStore();
const route = useRoute();
const dialogOpen = useQueryDialog(addDialogName, { allowed: () => auth.user?.role === 'SYSTEM_ADMIN' });
const { isPending, run: runPendingAction } = usePendingActions();
const oauthStatus = computed(() => route.query.oauth);
const { getLabel: getProviderTypeLabel } = useProviderType();
const providerTypeOptions = computed(() =>
  providerTypes.map((providerType) => ({ label: getProviderTypeLabel(providerType), value: providerType })),
);
const columnDefinition = computed<ProviderTableColumn[]>(() => [
  { accessorKey: 'displayName', header: t('providers.columns.name'), id: 'displayName' },
  { accessorKey: 'providerType', header: t('providers.columns.type'), id: 'providerType' },
  { accessorKey: 'baseUrl', header: t('providers.columns.baseUrl'), id: 'baseUrl' },
  { accessorKey: 'enabled', header: t('providers.columns.status'), id: 'enabled' },
  { accessorKey: 'lastSyncAt', header: t('providers.columns.lastSync'), id: 'lastSyncAt' },
  { enableHiding: false, header: t('providers.columns.actions'), id: 'actions' },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('providers.columns.name'), value: 'displayName' },
  { label: t('providers.columns.type'), value: 'providerType' },
  { label: t('providers.columns.status'), value: 'enabled' },
  { label: t('providers.columns.lastSync'), value: 'lastSyncAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('providers.columns.type'),
    type: FilterFieldType.Enum,
    value: 'providerType',
    values: providerTypeOptions.value.map(({ label, value }) => ({ label, value })),
  },
  { label: t('providers.columns.status'), type: FilterFieldType.Boolean, value: 'enabled' },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  {
    format: (value) => getProviderTypeLabel(value as ProviderType),
    label: t('providers.columns.type'),
    value: 'providerType',
  },
  {
    format: (value) => t(value ? 'providers.enabled' : 'providers.disabled'),
    label: t('providers.columns.status'),
    value: 'enabled',
  },
]);
const table = useDataTable<ProviderAccountRow>({
  columnDefinition,
  defaultItemsPerPage: 10,
  endpoint: 'provider-accounts',
  groupFields,
  name: 'provider-accounts',
  staticFields: ['id', 'enabled'],
});
const { error: tableError, page } = table;

useHead({ title: computed(() => t('providers.title')) });

/** Format a provider's last successful synchronization in the active interface locale. */
function formatLastSync(lastSyncAt: string | null): string {
  if (!lastSyncAt) return t('providers.neverSynced');
  return formatDateTime(lastSyncAt);
}

function openAddDialog(): void {
  dialogOpen.value = true;
}

/** Build a unique pending-state key for one provider action. */
function providerActionKey(action: 'delete' | 'toggle', providerId: string): string {
  return `${action}:${providerId}`;
}

/** Return whether any mutation is active for a provider row. */
function isProviderPending(providerId: string): boolean {
  return isPending(providerActionKey('delete', providerId)) || isPending(providerActionKey('toggle', providerId));
}

defineShortcuts({
  shift_n: () => openAddDialog(),
});

/** Refresh the list from its first page after the dialog creates an account. */
async function handleProviderCreated(): Promise<void> {
  page.value = 1;
  await table.reload();
}

/** Remove a provider account and refresh the current Query Kit page. */
async function remove(id: string): Promise<void> {
  await runPendingAction(providerActionKey('delete', id), async () => {
    await api.providerAccounts.delete(id);
    await table.reload();
  });
}

/** Enable or disable a provider account without changing its stored credentials. */
async function toggle(provider: ProviderAccount): Promise<void> {
  await runPendingAction(providerActionKey('toggle', provider.id), async () => {
    await api.providerAccounts.update(provider.id, { enabled: !provider.enabled });
    await table.reload();
  });
}

usePageErrors([{ failed: () => Boolean(tableError.value), label: () => t('providers.title'), retry: table.refresh }]);
onMounted(() => void table.initialize());
</script>
