<template>
  <LayoutPage
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-package-open', label: $t('updateRequests.back'), to: '/updates' },
      { label: title },
    ]"
    :description="request && `${request.repositoryOwner}/${request.repositoryName}`"
    :title="title"
  >
    <template #actions>
      <UButton
        color="neutral"
        icon="i-lucide-refresh-cw"
        variant="soft"
        :aria-label="$t('dashboard.refresh')"
        :loading="loading"
        @click="load"
      />
    </template>

    <UAlert
      v-if="loadError"
      class="mb-6"
      color="error"
      icon="i-lucide-circle-alert"
      variant="subtle"
      :title="$t('updateRequests.loadError')"
    />
    <div v-if="request" class="grid items-start gap-6 lg:grid-cols-3">
      <div class="space-y-6 lg:col-span-2">
        <ModulesUpdatesRequestStatusCard :request="request" @refresh="load" @updated="request = $event" />
        <ModulesUpdatesRequestItemsCard :items="request.items" />
      </div>
      <ModulesUpdatesRequestHistoryCard :request="request" />
    </div>
    <div v-else-if="loading" class="grid gap-6 lg:grid-cols-3">
      <USkeleton class="h-72 w-full lg:col-span-2" />
      <USkeleton class="h-72 w-full" />
    </div>
  </LayoutPage>
</template>

<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core';

import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import { useUpdateRequestState } from '~/composables/enums/update-request-state';
import type { UpdateRequestDetail } from '~/types/api/resources';
import { updateRequestTitle } from '~/util/update-request-title';

definePageMeta({ fullWidth: true });

const refreshIntervalMs = 15_000;
const route = useRoute();
const { t } = useI18n();
const api = useEzRepoApi();
const { isActive } = useUpdateRequestState();
const request = ref<UpdateRequestDetail>();
const loading = ref(false);
const loadError = ref(false);
const title = computed(() =>
  request.value
    ? updateRequestTitle(request.value, (count) => t('updateRequests.bundleName', { count }))
    : t('updateRequests.title'),
);

/** Load the current state and history of the update. */
async function load(): Promise<void> {
  if (loading.value) return;
  loading.value = true;
  try {
    request.value = (await api.updateRequests.get(String(route.params.id))).data;
    loadError.value = false;
  } catch {
    loadError.value = true;
  } finally {
    loading.value = false;
  }
}

useIntervalFn(() => {
  if (request.value && isActive(request.value.state)) void load();
}, refreshIntervalMs);
onMounted(() => void load());
useHead({ title });
</script>
