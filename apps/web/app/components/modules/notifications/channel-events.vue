<template>
  <div class="space-y-5 rounded-lg border border-default p-3 sm:p-4">
    <div>
      <h3 class="font-semibold">{{ $t('notifications.fields.events') }}</h3>
      <p class="text-sm text-muted">{{ $t('notifications.channels.eventsDescription') }}</p>
    </div>
    <div
      v-for="group in notificationEventGroups"
      :key="group.key"
      class="space-y-2"
      role="group"
      :aria-labelledby="`${id}-${group.key}`"
    >
      <h4 :id="`${id}-${group.key}`" class="text-sm font-semibold">
        {{ $t(`notifications.eventGroups.${group.key}`) }}
      </h4>
      <div v-for="eventType in group.events" :key="eventType" class="space-y-3 rounded-md bg-elevated p-3">
        <UCheckbox v-model="states[eventType].selected" :label="$t(`notifications.events.${eventType}`)" />
        <div v-if="states[eventType].selected" class="grid gap-3 pl-7 sm:grid-cols-2">
          <UFormField :label="$t('notifications.fields.repositoryFilters')">
            <USelectMenu
              v-model="states[eventType].repositoryIds"
              multiple
              class="w-full"
              value-key="value"
              :items="repositoryOptions"
              :placeholder="$t('notifications.fields.allRepositories')"
            />
          </UFormField>
          <UFormField v-if="group.key === 'WORKFLOW_RUNS'" :label="$t('notifications.fields.workflowPatterns')">
            <UInput v-model="states[eventType].workflowPatterns" class="w-full" placeholder="ci-*, release-*" />
          </UFormField>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { NotificationEventType } from '~/types/api/resources';
import { notificationEventGroups, type NotificationEventState } from '~/util/notification-event-groups';

defineProps<{ repositoryOptions: Array<{ label: string; value: string }> }>();
/** Shared state of the form. Cleared events keep their filters until the dialog opens again. */
const states = defineModel<Record<NotificationEventType, NotificationEventState>>({ required: true });
const id = useId();
</script>
