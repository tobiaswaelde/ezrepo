<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-git-branch', label: $t('layout.repositories') },
    ]"
    :description="$t('repositories.description')"
    :padded="false"
    :title="$t('repositories.title')"
  >
    <template #actions>
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
      <UButton
        v-if="isAdmin"
        data-guide="repository-add"
        icon="i-lucide-plus"
        :aria-label="$t('repositories.add')"
        @click="openAddDialog"
      >
        <span class="hidden sm:inline">{{ $t('repositories.add') }}</span>
      </UButton>
    </template>

    <CommonDataTable
      flexible-column="name"
      :empty="$t('repositories.empty')"
      :item-link="(item) => `/repositories/${item.id}`"
      :label="$t('repositories.title')"
      :table="table"
    >
      <template #name-cell="{ item }">
        <NuxtLink class="font-medium hover:underline" :to="`/repositories/${item.id}`">
          {{ item.name }}
        </NuxtLink>
      </template>
      <template #enabled-cell="{ item }">
        <UBadge variant="subtle" :color="item.enabled ? 'success' : 'neutral'">
          {{ item.enabled ? $t('repositories.enabled') : $t('repositories.disabled') }}
        </UBadge>
      </template>
      <template #id-cell="{ item }">
        <USkeleton v-if="webhookConfigurationsLoading" class="h-5 w-24" />
        <UBadge
          v-else-if="!webhookConfigurationsError"
          variant="subtle"
          :color="webhookConfiguration(item.id)?.configured ? 'success' : 'warning'"
        >
          {{
            $t(
              webhookConfiguration(item.id)?.configured
                ? 'repositories.webhook.configured'
                : 'repositories.webhook.notConfigured',
            )
          }}
        </UBadge>
        <UBadge v-else color="neutral" variant="subtle">{{ $t('repositories.webhook.unavailable') }}</UBadge>
      </template>
      <template #members-cell="{ item }">
        <UAvatarGroup size="sm" :max="5">
          <UTooltip v-for="member in item.members" :key="member.userId" :text="getUserIdentityLabel(member)">
            <CommonUserAvatar
              size="sm"
              :avatar-updated-at="member.avatarUpdatedAt"
              :first-name="member.firstName"
              :last-name="member.lastName"
              :user-id="member.userId"
              :username="member.username"
            />
          </UTooltip>
        </UAvatarGroup>
      </template>
      <template #workflowRunRetentionDays-cell="{ item }">
        <span class="text-sm text-muted">
          {{ item.workflowRunRetentionDays ?? $t('repositories.default') }}
        </span>
      </template>
      <template #workflowRunCount-cell="{ item }">
        <span class="tabular-nums">{{ item.workflowRunCount ?? 0 }}</span>
      </template>
      <template #lastSyncAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatLastSync(item.lastSyncAt) }}</span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end gap-1">
          <UTooltip :text="$t('dashboard.openProvider')">
            <UButton
              color="neutral"
              icon="i-tabler-external-link"
              rel="noreferrer"
              target="_blank"
              variant="ghost"
              :aria-label="$t('dashboard.openProvider')"
              :to="item.url"
            />
          </UTooltip>
          <UTooltip :text="isAdmin ? $t('repositoryDetails.edit') : $t('repositoryDetails.open')">
            <UButton
              color="neutral"
              icon="i-lucide-settings-2"
              variant="ghost"
              :aria-label="isAdmin ? $t('repositoryDetails.edit') : $t('repositoryDetails.open')"
              @click="openDetailsDialog(item.id)"
            />
          </UTooltip>
          <UTooltip v-if="isAdmin" :text="item.enabled ? $t('repositories.disable') : $t('repositories.enable')">
            <span class="inline-flex">
              <UButton
                color="neutral"
                variant="ghost"
                :aria-label="item.enabled ? $t('repositories.disable') : $t('repositories.enable')"
                :disabled="isPending(item.id)"
                :icon="item.enabled ? 'i-lucide-pause' : 'i-lucide-play'"
                :loading="isPending(item.id)"
                @click="toggle(item)"
              />
            </span>
          </UTooltip>
        </div>
      </template>
    </CommonDataTable>
    <ModulesRepositoriesAddDialog v-if="isAdmin" v-model:open="dialogOpen" @created="handleRepositoryCreated" />
    <ModulesRepositoriesDetailsDialog
      v-model:open="detailsDialogOpen"
      :repository-id="selectedRepositoryId"
      :webhook-configuration="selectedRepositoryWebhookConfiguration"
      :webhook-configuration-error="webhookConfigurationsError"
      :webhook-configuration-loading="webhookConfigurationsLoading"
      @reload-webhook="loadWebhookConfigurations"
      @updated="handleRepositoryUpdated"
      @webhook-updated="handleWebhookUpdated"
    />
  </LayoutPage>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';

import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { addDialogName, useQueryDialog } from '~/composables/app/query-dialog';
import { useProviderType } from '~/composables/enums/provider-type';
import { useDateTime } from '~/composables/use-date-time';
import { usePendingActions } from '~/composables/use-pending-actions';
import { useAuthStore } from '~/store/auth';
import type { ProviderType, Repository, RepositoryWebhookConfiguration } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';
import { getUserIdentityLabel } from '~/utils/user-identity';

type RepositoryRow = Repository & Record<string, unknown>;
type RepositoryTableColumn = ColumnDefinition<RepositoryRow> & { header: string; id: string };

definePageMeta({ fullWidth: true });

const { t } = useI18n();
const { formatDateTime } = useDateTime();
const { getLabel: getProviderTypeLabel } = useProviderType();
const api = useEzRepoApi();
const auth = useAuthStore();
const route = useRoute();
const router = useRouter();
const isAdmin = computed(() => auth.user?.role === 'SYSTEM_ADMIN');
const dialogOpen = useQueryDialog(addDialogName, { allowed: () => isAdmin.value });
const webhookConfigurations = ref<RepositoryWebhookConfiguration[]>([]);
const webhookConfigurationsLoading = ref(false);
const webhookConfigurationsError = ref(false);
const openedFromList = ref(false);
const selectedRepositoryId = computed(() =>
  typeof route.query.repository === 'string' && route.query.repository ? route.query.repository : undefined,
);
const selectedRepositoryWebhookConfiguration = computed(() =>
  selectedRepositoryId.value ? webhookConfiguration(selectedRepositoryId.value) : undefined,
);
const detailsDialogOpen = computed({
  get: () => Boolean(selectedRepositoryId.value),
  set: (isOpen: boolean) => {
    if (!isOpen) closeDetailsDialog();
  },
});
const { isPending, run: runPendingAction } = usePendingActions();
const columnDefinition = computed<RepositoryTableColumn[]>(() => {
  const columns: RepositoryTableColumn[] = [
    { accessorKey: 'owner', header: t('repositories.columns.owner'), id: 'owner' },
    { accessorKey: 'name', header: t('repositories.columns.name'), id: 'name' },
    { accessorKey: 'enabled', header: t('repositories.columns.status'), id: 'enabled' },
    { accessorKey: 'members', header: t('repositories.columns.members'), id: 'members', width: 200 },
    { accessorKey: 'workflowRunCount', header: t('repositories.columns.workflowRuns'), id: 'workflowRunCount' },
    {
      accessorKey: 'workflowRunRetentionDays',
      header: t('repositories.columns.retention'),
      id: 'workflowRunRetentionDays',
    },
    { accessorKey: 'lastSyncAt', header: t('repositories.columns.lastSync'), id: 'lastSyncAt' },
  ];
  // The status is loaded separately; reusing the already-required `id` field keeps it out of the resource projection.
  if (isAdmin.value) columns.push({ header: t('repositories.columns.webhook'), id: 'id' });
  columns.push({ enableHiding: false, header: t('repositories.columns.actions'), id: 'actions' });
  return columns;
});
const sortableFields = computed<SortingField[]>(() => [
  { label: t('repositories.columns.owner'), value: 'owner' },
  { label: t('repositories.columns.name'), value: 'name' },
  { label: t('repositories.columns.status'), value: 'enabled' },
  { label: t('repositories.columns.retention'), value: 'workflowRunRetentionDays' },
  { label: t('repositories.columns.lastSync'), value: 'lastSyncAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  { label: t('repositories.columns.status'), type: FilterFieldType.Boolean, value: 'enabled' },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  { label: t('repositories.columns.owner'), value: 'owner' },
  {
    format: (value) => t(value ? 'repositories.enabled' : 'repositories.disabled'),
    label: t('repositories.columns.status'),
    value: 'enabled',
  },
  {
    format: (value) => t(value ? 'repositories.enabled' : 'repositories.disabled'),
    label: t('packageUpdates.title'),
    value: 'updatesEnabled',
  },
  { label: t('repositories.provider'), value: 'providerAccountId' },
  {
    format: (value) => getProviderTypeLabel(value as ProviderType),
    label: t('providers.columns.type'),
    value: 'providerType',
  },
]);
const table = useDataTable<RepositoryRow>({
  columnDefinition,
  defaultItemsPerPage: 10,
  endpoint: 'repositories',
  groupFields,
  name: 'repositories',
  staticFields: ['id', 'enabled', 'url', 'workflowRunRetentionDays'],
});
const { error: tableError, items, page } = table;

useHead({ title: computed(() => t('repositories.title')) });

watch(selectedRepositoryId, (repositoryId) => {
  if (!repositoryId) openedFromList.value = false;
});

/** Format a repository's last successful synchronization in the active interface locale. */
function formatLastSync(lastSyncAt: string | null): string {
  if (!lastSyncAt) return t('repositories.neverSynced');
  return formatDateTime(lastSyncAt);
}

/** Resolve safe webhook metadata for one repository. */
function webhookConfiguration(repositoryId: string): RepositoryWebhookConfiguration | undefined {
  return webhookConfigurations.value.find((configuration) => configuration.repositoryId === repositoryId);
}

/** Load repository webhook states only for system administrators. */
async function loadWebhookConfigurations(): Promise<void> {
  if (!isAdmin.value) return;
  webhookConfigurationsLoading.value = true;
  webhookConfigurationsError.value = false;
  try {
    webhookConfigurations.value = (await api.repositories.webhookConfigurations()).data;
  } catch {
    webhookConfigurations.value = [];
    webhookConfigurationsError.value = true;
  } finally {
    webhookConfigurationsLoading.value = false;
  }
}

/** Open the dialog used to discover a provider-owned repository. */
function openAddDialog(): void {
  dialogOpen.value = true;
}

/** Open a repository dialog while adding a browser-history entry. */
async function openDetailsDialog(repositoryId: string): Promise<void> {
  openedFromList.value = true;
  await router.push({ hash: route.hash, query: { ...route.query, repository: repositoryId } });
}

/** Close a repository dialog without discarding unrelated URL state. */
function closeDetailsDialog(): void {
  if (openedFromList.value) {
    openedFromList.value = false;
    router.back();
    return;
  }

  const query = { ...route.query };
  delete query.repository;
  void router.replace({ hash: route.hash, query });
}

defineShortcuts({
  shift_n: () => {
    if (isAdmin.value) openAddDialog();
  },
});

usePageErrors([
  { failed: () => Boolean(tableError.value), label: () => t('repositories.title'), retry: table.refresh },
  {
    failed: webhookConfigurationsError,
    label: () => t('pageErrors.parts.webhooks'),
    retry: loadWebhookConfigurations,
  },
]);

/** Refresh the list from its first page after the dialog adds a repository. */
async function handleRepositoryCreated(): Promise<void> {
  page.value = 1;
  await Promise.all([table.reload(), loadWebhookConfigurations()]);
}

/** Replace a changed repository row without reloading the complete table. */
function handleRepositoryUpdated(repository: Repository): void {
  const existingRepository = items.value.find((item) => item.id === repository.id);
  table.updateRow({ ...existingRepository, ...repository } as RepositoryRow);
}

/** Replace webhook metadata changed in the repository detail card. */
function handleWebhookUpdated(configuration: RepositoryWebhookConfiguration): void {
  webhookConfigurations.value = [
    ...webhookConfigurations.value.filter((item) => item.repositoryId !== configuration.repositoryId),
    configuration,
  ];
}

/** Enable or disable a repository without changing its retention configuration. */
async function toggle(repository: Repository): Promise<void> {
  await runPendingAction(repository.id, async () => {
    await api.repositories.update(repository.id, {
      enabled: !repository.enabled,
      workflowRunRetentionDays: repository.workflowRunRetentionDays,
    });
    table.updateRow({ ...repository, enabled: !repository.enabled } as RepositoryRow);
  });
}

onMounted(() => void Promise.all([table.initialize(), loadWebhookConfigurations()]));
</script>
