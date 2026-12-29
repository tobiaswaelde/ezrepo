<template>
  <ModulesWorkflowRunsTablePage
    endpoint="workflow-runs"
    name="workflow-runs"
    :breadcrumbs="[
      { icon: 'i-lucide-layout-dashboard', label: $t('layout.dashboard'), to: '/' },
      { icon: 'i-lucide-list-tree', label: $t('layout.workflowRuns') },
    ]"
    :description="$t('workflowRuns.description')"
    :empty="$t('workflowRuns.empty')"
    :title="$t('workflowRuns.title')"
  />
</template>

<script setup lang="ts">
import { computed } from 'vue';

definePageMeta({ fullWidth: true });

const { t } = useI18n();

useHead({ title: computed(() => t('workflowRuns.title')) });
</script>
