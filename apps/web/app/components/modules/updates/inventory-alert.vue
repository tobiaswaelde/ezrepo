<template>
  <UAlert
    v-if="inventories.length === 0"
    color="info"
    icon="i-lucide-info"
    variant="subtle"
    :description="$t('packageUpdates.noInventoryDescription')"
    :title="$t('packageUpdates.noInventoryTitle')"
  />
  <UAlert
    v-else-if="outdated"
    color="warning"
    icon="i-lucide-triangle-alert"
    variant="subtle"
    :description="$t('packageUpdates.outdatedDescription', { repositories: outdated })"
    :title="$t('packageUpdates.outdatedTitle')"
  />
</template>

<script setup lang="ts">
import { useDateTime } from '~/composables/use-date-time';
import type { PackageInventoryStatus } from '~/types/api/resources';

const props = defineProps<{ inventories: PackageInventoryStatus[] }>();
const { formatDateTime } = useDateTime();
const outdated = computed(() =>
  props.inventories
    .filter((inventory) => inventory.outdated)
    .map(({ capturedAt, repositoryName, repositoryOwner }) => {
      return `${repositoryOwner}/${repositoryName} (${formatDateTime(capturedAt)})`;
    })
    .join(', '),
);
</script>
