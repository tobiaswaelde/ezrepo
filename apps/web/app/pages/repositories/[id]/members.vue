<template>
  <div v-if="repository" class="mx-auto w-full max-w-3xl space-y-6">
    <ModulesRepositoriesDetailsMembersCard :repository-id="repository.id" />
  </div>
</template>

<script setup lang="ts">
import { useRepositoryDetails } from '~/composables/api/repository-details';

definePageMeta({ middleware: 'admin' });

const { repository } = useRepositoryDetails();
</script>
