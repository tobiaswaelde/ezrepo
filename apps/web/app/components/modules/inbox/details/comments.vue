<template>
  <UCard :aria-busy="loading">
    <template #header>
      <h3 class="font-semibold">
        {{ $t('inbox.comments.title') }}
        <span v-if="result?.comments.length" class="font-normal text-muted">{{ result.comments.length }}</span>
      </h3>
    </template>
    <USkeleton v-if="loading && !result" class="h-16 w-full" />
    <template v-else-if="result?.state === 'AVAILABLE'">
      <p v-if="result.comments.length === 0" class="text-sm text-muted">{{ $t('inbox.comments.empty') }}</p>
      <ul v-else class="divide-y divide-default">
        <li v-for="comment in result.comments" :key="comment.id" class="py-4 first:pt-0 last:pb-0">
          <p class="mb-1 text-sm">
            <span class="font-semibold">{{ comment.author?.username ?? $t('inbox.details.deletedUser') }}</span>
            <ModulesInboxRelativeTime class="ml-2 text-muted" :value="comment.createdAt" />
          </p>
          <CommonSafeMarkdown :source="comment.body" />
        </li>
      </ul>
      <p v-if="result.truncated" class="mt-4 text-sm text-muted">{{ $t('inbox.comments.truncated') }}</p>
    </template>
    <div v-else class="flex flex-wrap items-center gap-3">
      <p class="text-sm text-muted">{{ $t(`inbox.comments.${result?.state ?? 'UNAVAILABLE'}`) }}</p>
      <UButton
        v-if="result?.state !== 'UNSUPPORTED'"
        color="neutral"
        size="lg"
        variant="soft"
        :label="$t('inbox.retry')"
        :loading="loading"
        @click="load"
      />
    </div>
  </UCard>
</template>

<script setup lang="ts">
import { useEzRepoApi } from '~/composables/api/ezrepo-api';
import type { WorkItemComments } from '~/types/api/resources';

const props = defineProps<{ id: string }>();
const api = useEzRepoApi();
const result = ref<WorkItemComments | null>(null);
const loading = ref(false);

/** Read the comments from the provider. They are separate, because the provider can be slow or unavailable. */
async function load(): Promise<void> {
  loading.value = true;
  try {
    result.value = (await api.workItems.comments(props.id)).data;
  } catch {
    result.value = null;
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>
