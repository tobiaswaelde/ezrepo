<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-inbox', label: $t('inbox.title'), to: '/inbox' },
    ]"
    :padded="false"
    :title="$t('inbox.title')"
  >
    <template #actions>
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        variant="soft"
        :aria-label="$t('dashboard.refresh')"
        :loading="loading"
        @click="refreshAll"
      />
    </template>
    <div class="flex min-h-0 flex-1">
      <ModulesInboxListPanel
        ref="list"
        :active-id="selectedId"
        :can-load-more="canLoadMore"
        :class="[wide ? 'w-96 shrink-0 border-r border-default' : 'w-full', { hidden: !wide && routeId }]"
        :filters="filters"
        :items="items"
        :load-error="loadError"
        :loading="loading"
        :query="query"
        :summary="summary"
        @change="setFilters"
        @load-more="loadMore"
        @refresh="refresh"
      />
      <ModulesInboxDetailsPanel
        v-if="wide || routeId"
        class="flex-1"
        data-guide="inbox-details"
        :autofocus="routeId !== null"
        :back-to="{ path: '/inbox', query }"
        :compact="!wide"
        :deciding="deciding"
        :item="item"
        :load-error="detailsError"
        :loading="detailsLoading || (loading && items.length === 0)"
        :outdated="outdated"
        @decide="decide"
      />
    </div>
  </LayoutPage>
</template>

<script setup lang="ts">
import { useMediaQuery } from '@vueuse/core';
import { usePageErrors } from '~/composables/app/page-errors';

import { useInbox } from '~/composables/app/inbox';
import { useInboxDetails } from '~/composables/app/inbox-details';

// The shared key keeps the list and its position while the selected item changes.
definePageMeta({ fullWidth: true, key: 'inbox' });

const { t } = useI18n();
const route = useRoute();
const router = useRouter();
const { canLoadMore, filters, items, loadError, loading, loadMore, query, refresh, setFilters, summary } = useInbox();
const list = useTemplateRef<{
  getScrollPosition: () => number;
  restore: (position: number, id: string) => void;
}>('list');
const wide = useMediaQuery('(min-width: 1024px)');
const routeId = computed(() => (route.params.id ? String(route.params.id) : null));
const selectedId = computed(() => routeId.value ?? (wide.value ? (items.value[0]?.id ?? null) : null));
const {
  decide,
  deciding,
  item,
  load: loadDetails,
  loadError: detailsError,
  loading: detailsLoading,
  outdated,
} = useInboxDetails(selectedId, updateList);
let listPosition = 0;

usePageErrors([
  { failed: loadError, label: () => t('inbox.title'), retry: refresh },
  { failed: detailsError, label: () => t('pageErrors.parts.entry'), retry: loadDetails },
]);
useHead({ title: computed(() => item.value?.title ?? t('inbox.title')) });

/** Load the list again. After a decision, open the next entry on wide screens and the list on narrow ones. */
async function updateList(decidedId?: string): Promise<void> {
  const path = route.fullPath;
  const index = items.value.findIndex(({ id }) => id === decidedId);
  await refresh();
  // The user opened something else in the meantime, or the entry is still part of the list.
  if (!decidedId || route.fullPath !== path || items.value.some(({ id }) => id === decidedId)) return;
  if (!wide.value) return void (await router.replace({ path: '/inbox', query: query.value }));
  if (index < 0) return;
  const next = items.value[Math.min(index, items.value.length - 1)];
  await router.replace({ path: next ? `/inbox/${next.id}` : '/inbox', query: query.value });
}

async function refreshAll(): Promise<void> {
  await Promise.all([refresh(), loadDetails()]);
}

// Narrow screens hide the list behind the details, which resets its position.
watch(routeId, async (id, previousId) => {
  if (wide.value) return;
  if (!previousId) listPosition = list.value?.getScrollPosition() ?? 0;
  if (id || !previousId) return;
  await nextTick();
  list.value?.restore(listPosition, previousId);
});
</script>
