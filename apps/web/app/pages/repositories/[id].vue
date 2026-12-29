<template>
  <LayoutPage
    full-width
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-git-branch', label: $t('layout.repositories'), to: '/repositories' },
      { label: repositoryName },
    ]"
    :title="repositoryName"
  >
    <template #actions>
      <UButton
        v-if="isAdmin && repository"
        color="neutral"
        icon="i-lucide-refresh-cw"
        variant="soft"
        :label="$t('repositoryDetails.refresh')"
        :loading="refreshing"
        @click="refreshRepository"
      />
      <UButton
        v-if="isAdmin && repository"
        icon="i-lucide-download"
        :label="$t('repositoryDetails.syncWorkflowRuns')"
        :loading="syncing"
        @click="syncRepository"
      />
      <UButton
        v-if="repository"
        color="neutral"
        icon="i-tabler-external-link"
        rel="noreferrer"
        target="_blank"
        variant="soft"
        :label="$t('dashboard.openProvider')"
        :to="repository.url"
      />
    </template>

    <template v-if="isAdmin" #navigation>
      <UNavigationMenu highlight class="-mx-1 flex-1" data-guide="repository-tabs" :items="navigation" />
    </template>

    <div v-if="loading" class="space-y-6">
      <USkeleton class="h-44 w-full" />
      <USkeleton class="h-72 w-full" />
    </div>
    <NuxtPage v-else-if="repository" />
  </LayoutPage>
</template>

<script setup lang="ts">
import type { NavigationMenuItem } from '#ui/types';
import { computed, ref } from 'vue';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { provideRepositoryDetails } from '~/composables/api/repository-details';
import { usePageErrors } from '~/composables/app/page-errors';
import { useAuthStore } from '~/store/auth';
import { hasAccess } from '~/util/access';

definePageMeta({ fullWidth: true });

const route = useRoute();
const { t } = useI18n();
const api = useEzRepoApi();
const auth = useAuthStore();
const toast = useToast();
const repositoryId = computed(() => String(route.params.id));
const { forbidden, load, loadError, loading, repository, update } = provideRepositoryDetails(repositoryId);
const refreshing = ref(false);
const syncing = ref(false);
const isAdmin = computed(() => hasAccess(auth.user?.role, 'SYSTEM_ADMIN'));
const repositoryName = computed(() =>
  repository.value ? `${repository.value.owner}/${repository.value.name}` : t('repositoryDetails.title'),
);
// The guide of the overview points to the tabs, because their content is on other pages.
const navigation = computed<NavigationMenuItem[][]>(() => {
  const path = `/repositories/${repositoryId.value}`;
  return [
    [
      { exact: true, icon: 'i-lucide-layout-dashboard', label: t('repositoryDetails.tabs.overview'), to: path },
      { icon: 'i-lucide-settings-2', label: t('repositoryDetails.tabs.general'), to: `${path}/settings` },
      {
        'data-guide': 'repository-webhook-tab',
        icon: 'i-lucide-webhook',
        label: t('repositoryDetails.tabs.webhook'),
        to: `${path}/webhook`,
      },
      {
        'data-guide': 'repository-automation-tab',
        icon: 'i-lucide-bot',
        label: t('repositoryDetails.tabs.automation'),
        to: `${path}/automation`,
      },
      {
        'data-guide': 'repository-members-tab',
        icon: 'i-lucide-users',
        label: t('repositoryDetails.tabs.members'),
        to: `${path}/members`,
      },
    ],
  ];
});

useHead({ title: repositoryName });

/** Refresh provider-owned repository identity without discarding page status data. */
async function refreshRepository(): Promise<void> {
  if (!repository.value || refreshing.value) return;
  refreshing.value = true;
  try {
    update((await api.repositories.refresh(repository.value.id)).data);
    toast.add({ color: 'success', title: t('repositoryDetails.refreshSuccess') });
  } catch {
    toast.add({ color: 'error', title: t('repositoryDetails.refreshError') });
  } finally {
    refreshing.value = false;
  }
}

/** Queue a read-only synchronization and immediately reflect the active job. */
async function syncRepository(): Promise<void> {
  if (!repository.value || syncing.value) return;
  syncing.value = true;
  try {
    await api.repositories.sync(repository.value.id);
    repository.value.syncState.status = 'PENDING';
    toast.add({ color: 'success', title: t('repositoryDetails.syncWorkflowRunsQueued') });
  } catch {
    toast.add({ color: 'error', title: t('repositoryDetails.syncWorkflowRunsError') });
  } finally {
    syncing.value = false;
  }
}

usePageErrors([
  {
    failed: loadError,
    label: repositoryName,
    message: () => (forbidden.value ? t('repositoryDetails.unauthorized') : undefined),
    retry: load,
  },
]);
</script>
