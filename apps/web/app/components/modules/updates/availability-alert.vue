<template>
  <UAlert
    v-if="blocked.length > 0"
    color="neutral"
    icon="i-lucide-info"
    variant="subtle"
    :title="$t('updateRequests.unavailableTitle')"
  >
    <template #description>
      <ul>
        <li v-for="repository in blocked" :key="repository.repositoryId" class="flex flex-wrap gap-x-2">
          <NuxtLink class="font-medium underline" :to="`/repositories/${repository.repositoryId}`">
            {{ repository.repositoryOwner }}/{{ repository.repositoryName }}
          </NuxtLink>
          <span>{{ $t(`updateRequests.blockers.${repository.blocker}`) }}</span>
        </li>
      </ul>
    </template>
  </UAlert>
</template>

<script setup lang="ts">
import type { UpdateRepositoryStatus } from '~/types/api/resources';

const props = defineProps<{
  /** Visible repositories with their update availability. */
  repositories: UpdateRepositoryStatus[];
}>();
const blocked = computed(() => props.repositories.filter(({ blocker, canManage }) => canManage && blocker));
</script>
