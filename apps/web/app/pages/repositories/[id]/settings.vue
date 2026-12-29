<template>
  <div v-if="repository" class="mx-auto w-full max-w-3xl space-y-6">
    <ModulesRepositoriesDetailsGeneralCard editable :repository="repository" @updated="update" />
    <ModulesRepositoriesDetailsWorkflowFiltersCard :repository-id="repository.id" />
  </div>
</template>

<script setup lang="ts">
import { useRepositoryDetails } from '~/composables/api/repository-details';

definePageMeta({ middleware: 'admin' });

const { repository, update } = useRepositoryDetails();
</script>
