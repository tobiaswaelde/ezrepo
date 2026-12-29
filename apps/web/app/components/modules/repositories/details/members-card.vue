<template>
  <UCard :ui="{ body: 'space-y-4' }">
    <template #header>
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="font-semibold">{{ $t('repositoryDetails.members') }}</h2>
          <p class="text-sm text-muted">{{ $t('repositoryDetails.membersDescription') }}</p>
        </div>
        <div class="flex shrink-0">
          <CommonDataTableToolbar :sort-fields="sortableFields" :table="table" />
          <CommonDocsLink area="members" />
        </div>
      </div>
    </template>

    <UAlert
      v-if="error"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('repositoryDetails.saveError')"
    />
    <div class="flex flex-col gap-2 sm:flex-row">
      <USelectMenu
        v-model="form.userId"
        class="flex-1"
        value-key="value"
        :items="availableUserOptions"
        :placeholder="$t('repositoryDetails.memberPlaceholder')"
        searchable
      >
        <template #item-leading="{ item }">
          <CommonUserAvatar
            size="2xs"
            :avatar-updated-at="item.avatarUpdatedAt"
            :first-name="item.firstName"
            :last-name="item.lastName"
            :user-id="item.userId"
            :username="item.username"
          />
        </template>
      </USelectMenu>
      <USelect v-model="form.role" class="sm:w-48" :items="membershipRoleOptions" />
      <UButton
        icon="i-lucide-user-plus"
        :aria-label="$t('repositoryDetails.addMember')"
        :disabled="!form.userId"
        :loading="adding"
        @click="addMember"
      />
    </div>

    <CommonDataTable
      flexible-column="username"
      :empty="$t('repositoryDetails.noMembers')"
      :label="$t('repositoryDetails.members')"
      :table="table"
    >
      <template #username-cell="{ item }">
        <div class="flex items-center gap-2">
          <CommonUserAvatar
            size="xs"
            :avatar-updated-at="item.user.avatarUpdatedAt"
            :first-name="item.user.firstName"
            :last-name="item.user.lastName"
            :user-id="item.user.id"
            :username="item.user.username"
          />
          <div class="min-w-0">
            <p class="truncate">{{ getUserDisplayName(item.user) }}</p>
            <p v-if="getUserDisplayName(item.user) !== item.user.username" class="truncate text-xs text-muted">
              @{{ item.user.username }}
            </p>
          </div>
        </div>
      </template>
      <template #access-cell="{ item }">
        <USelect
          class="w-44"
          :items="membershipRoleOptions"
          :disabled="isMembershipPending(item.userId)"
          :loading="isPending(memberActionKey('role', item.userId))"
          :model-value="item.role"
          @update:model-value="updateMemberRole(item, $event as RepositoryRole)"
        />
      </template>
      <template #actions-cell="{ item }">
        <div class="flex justify-end">
          <UTooltip :portal="false" :text="$t('repositoryDetails.removeMember')">
            <span class="inline-flex">
              <UButton
                color="error"
                icon="i-lucide-user-minus"
                variant="ghost"
                :aria-label="$t('repositoryDetails.removeMember')"
                :disabled="isMembershipPending(item.userId)"
                :loading="isPending(memberActionKey('remove', item.userId))"
                @click="removeMember(item.userId)"
              />
            </span>
          </UTooltip>
        </div>
      </template>
    </CommonDataTable>
  </UCard>
</template>

<script setup lang="ts">
import type { SortingField } from '@querry-kit/nuxt-ui/types';
import { computed, onMounted, reactive, ref } from 'vue';

import { defineProps } from 'vue';
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useLocalTable } from '~/composables/api/local-table';
import { usePageErrors } from '~/composables/app/page-errors';
import { useTableGroups } from '~/composables/app/table-groups';
import { usePendingActions } from '~/composables/use-pending-actions';
import type { RepositoryMembership, RepositoryRole, User } from '~/types/api/resources';
import type { ColumnDefinition } from '~/types/table';
import { getUserDisplayName, getUserIdentityLabel } from '~/utils/user-identity';

type MemberRow = RepositoryMembership & Record<string, unknown> & { username: string };

const props = defineProps<{
  repositoryId: string;
}>();

const { t } = useI18n();
const api = useEzRepoApi();
const { enumField } = useTableGroups();
const { isPending, run: runPendingAction } = usePendingActions();
const memberships = ref<RepositoryMembership[]>([]);
const users = ref<User[]>([]);
const loading = ref(true);
const adding = ref(false);
const error = ref(false);
const loadError = ref(false);
const form = reactive<{ role: RepositoryRole; userId: string | undefined }>({ role: 'VIEWER', userId: undefined });
const membershipRoleOptions = computed(() => [
  { label: t('roles.VIEWER'), value: 'VIEWER' },
  { label: t('roles.MANAGER'), value: 'MANAGER' },
]);
const availableUserOptions = computed(() => {
  const memberIds = new Set(memberships.value.map((membership) => membership.userId));
  return users.value
    .filter((user) => user.role !== 'SYSTEM_ADMIN' && !memberIds.has(user.id))
    .map((user) => ({
      avatarUpdatedAt: user.avatarUpdatedAt,
      firstName: user.firstName,
      label: getUserIdentityLabel(user),
      lastName: user.lastName,
      userId: user.id,
      username: user.username,
      value: user.id,
    }));
});
const rows = computed<MemberRow[]>(() =>
  memberships.value.map((membership) => ({ ...membership, username: membership.user.username })),
);
const columnDefinition = computed<ColumnDefinition<MemberRow>[]>(() => [
  { accessorKey: 'username', header: t('repositoryDetails.user'), id: 'username' },
  // Its own identifier keeps the role editable while the table is grouped by role.
  { header: t('repositoryDetails.role'), id: 'access', width: 208 },
  { header: t('repositoryDetails.actions'), id: 'actions', width: 100 },
]);
const sortableFields = computed<SortingField[]>(() => [
  { label: t('repositoryDetails.user'), value: 'username' },
  { label: t('repositoryDetails.role'), value: 'role' },
]);
const table = useLocalTable<MemberRow>({
  columnDefinition,
  failed: loadError,
  groupFields: computed(() => [enumField('role', t('repositoryDetails.role'), 'roles')]),
  loading,
  name: 'repository-members',
  rows,
});

/** Build a unique pending-state key for one membership action. */
function memberActionKey(action: 'remove' | 'role', userId: string): string {
  return `${action}:${userId}`;
}

/** Return whether a membership mutation is active for a user row. */
function isMembershipPending(userId: string): boolean {
  return isPending(memberActionKey('remove', userId)) || isPending(memberActionKey('role', userId));
}

/** Load the user pool and explicit access records required by the member table. */
async function load(): Promise<void> {
  loading.value = true;
  try {
    const [membershipsResponse, usersResponse] = await Promise.all([
      api.repositories.listMemberships(props.repositoryId),
      api.users.list(),
    ]);
    memberships.value = membershipsResponse.data;
    users.value = usersResponse.data.items;
    loadError.value = false;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

/** Grant the selected system user explicit repository access. */
async function addMember(): Promise<void> {
  if (!form.userId) return;

  adding.value = true;
  error.value = false;
  try {
    const { data } = await api.repositories.upsertMembership(props.repositoryId, form.userId, { role: form.role });
    memberships.value = [...memberships.value, data].sort((left, right) =>
      left.user.username.localeCompare(right.user.username),
    );
    form.userId = undefined;
    form.role = 'VIEWER';
  } catch {
    error.value = true;
  } finally {
    adding.value = false;
  }
}

/** Change a repository member's explicit access role. */
async function updateMemberRole(membership: RepositoryMembership, role: RepositoryRole): Promise<void> {
  await runPendingAction(memberActionKey('role', membership.userId), async () => {
    error.value = false;
    try {
      const { data } = await api.repositories.upsertMembership(props.repositoryId, membership.userId, { role });
      memberships.value = memberships.value.map((current) => (current.id === membership.id ? data : current));
    } catch {
      error.value = true;
    }
  });
}

/** Revoke explicit repository access from one user. */
async function removeMember(userId: string): Promise<void> {
  await runPendingAction(memberActionKey('remove', userId), async () => {
    error.value = false;
    try {
      await api.repositories.deleteMembership(props.repositoryId, userId);
      memberships.value = memberships.value.filter((membership) => membership.userId !== userId);
    } catch {
      error.value = true;
    }
  });
}

usePageErrors([{ failed: loadError, label: () => t('repositoryDetails.members'), retry: load }]);
onMounted(() => void load());
</script>
