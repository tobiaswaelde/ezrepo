<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-users', label: $t('layout.users') },
    ]"
    :description="$t('users.description')"
    :padded="false"
    :title="$t('users.title')"
  >
    <template #actions>
      <CommonDataTableToolbar :filter-fields="filterFields" :sort-fields="sortableFields" :table="table" />
    </template>

    <CommonDataTable flexible-column="username" :empty="$t('users.empty')" :label="$t('users.title')" :table="table">
      <template #username-cell="{ item }">
        <div class="flex items-center gap-2">
          <CommonUserAvatar
            size="xs"
            :avatar-updated-at="item.avatarUpdatedAt"
            :first-name="item.firstName"
            :last-name="item.lastName"
            :user-id="item.id"
            :username="item.username"
          />
          <div class="min-w-0">
            <p class="truncate font-medium">{{ getUserDisplayName(item) }}</p>
            <p v-if="getUserDisplayName(item) !== item.username" class="truncate text-xs text-muted">
              @{{ item.username }}
            </p>
          </div>
        </div>
      </template>
      <template #role-cell="{ item }">
        <UBadge color="neutral" variant="subtle">{{ $t(`roles.${item.role}`) }}</UBadge>
      </template>
      <template #authProvider-cell="{ item }">
        <UBadge variant="subtle" :color="item.authProvider === 'OIDC' ? 'info' : 'neutral'">
          {{ $t(`users.authProviders.${item.authProvider}`) }}
        </UBadge>
      </template>
      <template #createdAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatTimestamp(item.createdAt) }}</span>
      </template>
      <template #updatedAt-cell="{ item }">
        <span class="whitespace-nowrap text-sm text-muted">{{ formatTimestamp(item.updatedAt) }}</span>
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end">
          <UTooltip :text="$t('mcp.manageUserTokens')">
            <UButton
              color="neutral"
              icon="i-lucide-key-round"
              variant="ghost"
              :aria-label="$t('mcp.manageUserTokens')"
              @click="manageTokens(item)"
            />
          </UTooltip>
          <UTooltip :text="$t('users.delete')">
            <span class="inline-flex">
              <UButton
                color="error"
                icon="i-lucide-trash-2"
                variant="ghost"
                :aria-label="$t('users.delete')"
                :disabled="item.id === auth.user?.id || isPending(item.id)"
                :loading="isPending(item.id)"
                @click="remove(item.id)"
              />
            </span>
          </UTooltip>
        </div>
      </template>
    </CommonDataTable>
  </LayoutPage>

  <ModulesMcpUserTokenDialog v-model:open="tokenDialogOpen" :user="selectedUser" />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

import { FilterFieldType, type FilterField, type SortingField } from '@querry-kit/nuxt-ui/types';
import { useDataTable, type DataTableGroupField } from '~/composables/api/data-table';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { useDateTime } from '~/composables/use-date-time';
import { usePendingActions } from '~/composables/use-pending-actions';
import { useAuthStore } from '~/store/auth';
import type { User } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';
import { getUserDisplayName } from '~/utils/user-identity';

type UserRole = User['role'];
type UserRow = User & Record<string, unknown>;
type UserTableColumn = ColumnDefinition<UserRow> & { header: string; id: string };

definePageMeta({ fullWidth: true });

const { t } = useI18n();
const { formatDateTime } = useDateTime();
const { enumField } = useTableGroups();
const api = useEzRepoApi();
const auth = useAuthStore();
const selectedUser = ref<User | null>(null);
const tokenDialogOpen = ref(false);
const { isPending, run: runPendingAction } = usePendingActions();
const userRoleOptions = computed<Array<{ label: string; value: UserRole }>>(() =>
  (['SYSTEM_ADMIN', 'MANAGER', 'VIEWER'] as UserRole[]).map((role) => ({ label: t(`roles.${role}`), value: role })),
);
const columnDefinition = computed<UserTableColumn[]>(() => [
  { accessorKey: 'username', header: t('users.columns.username'), id: 'username' },
  { accessorKey: 'role', header: t('users.columns.role'), id: 'role' },
  { accessorKey: 'authProvider', header: t('users.columns.authProvider'), id: 'authProvider' },
  { accessorKey: 'createdAt', header: t('users.columns.createdAt'), id: 'createdAt' },
  { accessorKey: 'updatedAt', header: t('users.columns.updatedAt'), id: 'updatedAt' },
  { enableHiding: false, header: t('users.columns.actions'), id: 'actions' },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('users.columns.username'), value: 'username' },
  { label: t('users.columns.role'), value: 'role' },
  { label: t('users.columns.authProvider'), value: 'authProvider' },
  { label: t('users.columns.createdAt'), value: 'createdAt' },
  { label: t('users.columns.updatedAt'), value: 'updatedAt' },
]);
const filterFields = computed<FilterField[]>(() => [
  {
    label: t('users.columns.role'),
    type: FilterFieldType.Enum,
    value: 'role',
    values: userRoleOptions.value,
  },
]);
const groupFields = computed<DataTableGroupField[]>(() => [
  enumField('role', t('users.columns.role'), 'roles'),
  enumField('authProvider', t('users.columns.authProvider'), 'users.authProviders'),
]);
const table = useDataTable<UserRow>({
  columnDefinition,
  defaultItemsPerPage: 10,
  endpoint: 'users',
  groupFields,
  name: 'users',
  staticFields: ['authProvider', 'avatarUpdatedAt', 'firstName', 'id', 'lastName'],
});
const { error: tableError } = table;

useHead({ title: computed(() => t('users.title')) });

function manageTokens(user: User): void {
  selectedUser.value = user;
  tokenDialogOpen.value = true;
}

/** Format an account timestamp in the active interface locale. */
function formatTimestamp(timestamp: string): string {
  return formatDateTime(timestamp);
}

/** Delete a system user and refresh the current Query Kit page. */
async function remove(id: string): Promise<void> {
  await runPendingAction(id, async () => {
    await api.users.delete(id);
    await table.reload();
  });
}

usePageErrors([{ failed: () => Boolean(tableError.value), label: () => t('users.title'), retry: table.refresh }]);
onMounted(() => void table.initialize());
</script>
