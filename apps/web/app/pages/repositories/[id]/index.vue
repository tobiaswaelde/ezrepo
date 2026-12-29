<template>
  <div v-if="repository" class="mx-auto w-full max-w-7xl space-y-6">
    <ModulesRepositoriesDetailsSyncStatusCard data-guide="repository-sync" :repository="repository" />

    <div class="grid items-start gap-6" :class="canViewAlerts ? 'lg:grid-cols-2' : 'xl:grid-cols-3'">
      <ModulesRepositoriesDetailsActivitySection
        data-guide="repository-activity"
        kind="workflowRuns"
        :repository-id="repository.id"
      />
      <ModulesRepositoriesDetailsActivitySection kind="issues" :repository-id="repository.id" />
      <ModulesRepositoriesDetailsActivitySection kind="pullRequests" :repository-id="repository.id" />
      <ModulesRepositoriesDetailsActivitySection
        v-if="canViewAlerts"
        kind="securityAlerts"
        :repository-id="repository.id"
      />
    </div>

    <ModulesRepositoriesDetailsGeneralCard v-if="!isAdmin" :editable="false" :repository="repository" />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

import { useRepositoryDetails } from '~/composables/api/repository-details';
import { useAuthStore } from '~/store/auth';
import { hasAccess } from '~/util/access';

const auth = useAuthStore();
const { repository } = useRepositoryDetails();
const isAdmin = computed(() => hasAccess(auth.user?.role, 'SYSTEM_ADMIN'));
const canViewAlerts = computed(() => hasAccess(auth.user?.role, 'MANAGER'));
</script>
