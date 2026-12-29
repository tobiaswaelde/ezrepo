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
        @click="refresh"
      />
    </template>
    <div class="flex min-h-0 flex-1">
      <ModulesInboxListPanel
        ref="list"
        class="w-full lg:w-96 lg:shrink-0 lg:border-r lg:border-default"
        :active-id="activeId"
        :can-load-more="canLoadMore"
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
    </div>
  </LayoutPage>
</template>

<script setup lang="ts">
import { useInbox } from '~/composables/app/inbox';

// The shared key keeps the list and its position while the selected item changes.
definePageMeta({ fullWidth: true, key: 'inbox' });

const { t } = useI18n();
const route = useRoute();
const { canLoadMore, filters, items, loadError, loading, loadMore, query, refresh, setFilters, summary } = useInbox();
const activeId = computed(() => (route.params.id ? String(route.params.id) : null));

useHead({ title: computed(() => t('inbox.title')) });
</script>
