<template>
  <UModal
    v-model:open="open"
    :description="t('commandPalette.description')"
    :title="t('commandPalette.title')"
    :ui="{ body: 'p-0 sm:p-0', content: 'sm:max-w-2xl' }"
  >
    <template #body>
      <UCommandPalette
        v-if="open"
        v-model:search-term="query"
        preserve-group-order
        :aria-label="t('commandPalette.title')"
        :fuse="{ resultLimit: 50 }"
        :groups="groups"
        :loading="isSearching"
        :placeholder="t('commandPalette.searchPlaceholder')"
        :ui="{ root: 'max-h-[min(70vh,36rem)]' }"
        @update:open="open = $event"
      >
        <template #empty>
          <p class="px-4 py-8 text-center text-sm text-muted">
            {{
              !canSearch
                ? t('layout.searchHint')
                : isSearching
                  ? t('layout.searchLoading')
                  : t('commandPalette.noResults')
            }}
          </p>
        </template>
      </UCommandPalette>
      <span class="sr-only" aria-live="polite">{{ resultAnnouncement }}</span>
    </template>
  </UModal>

  <ModulesProvidersAddDialog v-if="isAdmin" v-model:open="providerDialogOpen" />
  <ModulesRepositoriesAddDialog v-if="isAdmin" v-model:open="repositoryDialogOpen" />
</template>

<script setup lang="ts">
import type { CommandPaletteGroup, CommandPaletteItem } from '#ui/types';
import { computed, nextTick, type Ref, ref, watch } from 'vue';

import { useCommandPalette } from '~/composables/app/command-palette';
import { useGlobalSearch } from '~/composables/app/global-search';
import { rankSearchResults } from '~/composables/app/global-search-ranking';
import { useNavigationItems } from '~/composables/app/navigation-items';
import { useProviderType } from '~/composables/enums/provider-type';
import { useAuthStore } from '~/store/auth';
import type { Issue, PullRequest } from '~/types/api/resources';

const { t } = useI18n();
const auth = useAuthStore();
const { close: closePalette, open } = useCommandPalette();
const { navigationSearchItems } = useNavigationItems();
const { getLabel: getProviderTypeLabel } = useProviderType();
const query = ref('');
const providerDialogOpen = ref(false);
const repositoryDialogOpen = ref(false);
const isAdmin = computed(() => auth.user?.role === 'SYSTEM_ADMIN');
const { canSearch, isSearching, issues, providerAccounts, pullRequests, repositories, workflowRuns, ...search } =
  useGlobalSearch(query);
const navigationCommands = computed<CommandPaletteItem[]>(() =>
  filterCommands(
    navigationSearchItems.value.map((item) => ({
      id: `navigation:${item.to}`,
      icon: item.icon,
      label: item.label,
      onSelect: closePalette,
      to: item.to,
    })),
  ),
);
const actionCommands = computed<CommandPaletteItem[]>(() => {
  if (!isAdmin.value) return [];
  return [
    {
      description: t('commandPalette.addProviderDescription'),
      icon: 'i-lucide-plug-zap',
      id: 'action:add-provider',
      label: t('commandPalette.addProvider'),
      onSelect: () => openDialog(providerDialogOpen),
    },
    {
      description: t('commandPalette.addRepositoryDescription'),
      icon: 'i-lucide-git-fork',
      id: 'action:add-repository',
      label: t('commandPalette.addRepository'),
      onSelect: () => openDialog(repositoryDialogOpen),
    },
  ];
});
const groups = computed<CommandPaletteGroup[]>(() => {
  const commands = [
    createGroup('navigation', t('layout.searchNavigation'), navigationCommands.value),
    createGroup('actions', t('commandPalette.actions'), filterCommands(actionCommands.value)),
  ];
  const workItems = [
    createResourceGroup('issues', t('layout.issues'), issues, (issue) =>
      toWorkItemCommand('issues', 'i-tabler-circle-dot', issue),
    ),
    createResourceGroup('pull-requests', t('layout.pullRequests'), pullRequests, (pullRequest) =>
      toWorkItemCommand('pull-requests', 'i-tabler-git-pull-request', pullRequest),
    ),
  ];
  const repositoryGroup = createResourceGroup(
    'repositories',
    t('layout.searchRepositories'),
    repositories,
    ({ id, name, owner, url }) => ({
      description: url,
      icon: 'i-lucide-git-fork',
      id: `repository:${id}`,
      label: `${owner}/${name}`,
      onSelect: closePalette,
      to: `/repositories/${id}`,
    }),
  );
  const others = [
    createResourceGroup('workflow-runs', t('layout.searchWorkflowRuns'), workflowRuns, (run) => ({
      description: `${run.repositoryOwner}/${run.repositoryName} · ${run.displayTitle}`,
      external: true,
      icon: 'i-tabler-activity',
      id: `workflow-run:${run.id}`,
      label: run.workflowName,
      onSelect: closePalette,
      suffix: t(`workflowStatus.${run.status}`),
      target: '_blank',
      to: run.url,
    })),
    createResourceGroup('providers', t('layout.searchProviders'), providerAccounts, (provider) => ({
      description: provider.baseUrl ?? undefined,
      icon: 'i-lucide-plug-zap',
      id: `provider:${provider.id}`,
      label: provider.displayName,
      onSelect: closePalette,
      suffix: getProviderTypeLabel(provider.providerType),
      to: '/admin/providers',
    })),
  ];
  return search.query.value.isNumber
    ? [...workItems, ...commands, repositoryGroup, ...others]
    : [...commands, repositoryGroup, ...workItems, ...others];
});
const resultCount = computed(() =>
  groups.value.reduce((count, group) => count + (group.items ?? []).filter((item) => !item.isFailure).length, 0),
);
const resultAnnouncement = computed(() => {
  if (!canSearch.value) return '';
  return isSearching.value ? t('layout.searchLoading') : t('layout.searchResultCount', { count: resultCount.value });
});

/** Select the commands whose name or description contains the input, best matches first. */
function filterCommands(commands: CommandPaletteItem[]): CommandPaletteItem[] {
  const term = query.value.trim().toLocaleLowerCase();
  if (!term) return commands;
  const matches = commands.filter(({ description, label }) =>
    `${label} ${description ?? ''}`.toLocaleLowerCase().includes(term),
  );
  return rankSearchResults(
    matches,
    term,
    ({ description, id, label }) => ({ id: String(id), label: label ?? '', supportingText: description }),
    matches.length,
  );
}

/** Describe a group whose entries are already filtered. */
function createGroup(id: string, label: string, items: CommandPaletteItem[]): CommandPaletteGroup {
  return { id, ignoreFilter: true, items, label };
}

/** Show the results of one resource, or one line with a retry when they could not be loaded. */
function createResourceGroup<T>(
  id: string,
  label: string,
  resource: { error: Ref<boolean>; items: Ref<T[]>; retry: () => Promise<void> },
  toCommand: (item: T) => CommandPaletteItem,
): CommandPaletteGroup {
  if (!resource.error.value) return createGroup(id, label, resource.items.value.map(toCommand));
  return createGroup(id, label, [
    {
      icon: 'i-lucide-circle-alert',
      id: `${id}:retry`,
      isFailure: true,
      label: t('commandPalette.groupFailed', { group: label }),
      onSelect: () => void resource.retry(),
      suffix: t('pageErrors.retry'),
    },
  ]);
}

/** Describe an issue or pull request that opens in ezRepo. */
function toWorkItemCommand(path: string, icon: string, item: Issue | PullRequest): CommandPaletteItem {
  return {
    description: `${item.repositoryOwner}/${item.repositoryName}`,
    icon,
    id: `${path}:${item.id}`,
    label: `#${item.number} ${item.title}`,
    onSelect: closePalette,
    suffix: t(`workItems.states.${item.state}`),
    to: `/${path}/${item.id}`,
  };
}

/** Close the palette before handing focus and loading state to an existing creation dialog. */
function openDialog(dialogOpen: { value: boolean }): void {
  closePalette();
  void nextTick(() => {
    dialogOpen.value = true;
  });
}

watch(open, (isOpen) => {
  if (!isOpen) query.value = '';
});
</script>
