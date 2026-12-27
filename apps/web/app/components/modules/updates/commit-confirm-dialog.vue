<template>
  <UModal v-model:open="open" :description="description" :dismissible="!loading" :title="title">
    <template #body>
      <dl class="text-sm">
        <dt class="text-muted">{{ $t('updateRequests.commit') }}</dt>
        <dd class="font-mono wrap-anywhere">{{ headSha }}</dd>
      </dl>
    </template>
    <template #footer>
      <div class="flex w-full justify-end gap-2">
        <UButton
          color="neutral"
          variant="ghost"
          :disabled="loading"
          :label="$t('updateRequests.close')"
          @click="open = false"
        />
        <UButton :icon="icon" :label="confirmLabel" :loading="loading" @click="emit('confirm')" />
      </div>
    </template>
  </UModal>
</template>

<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true });
const props = defineProps<{
  confirmLabel: string;
  description: string;
  headSha: string | null;
  icon: string;
  loading: boolean;
  title: string;
}>();
const emit = defineEmits<{ confirm: [] }>();

// A new commit needs a new look at the pull request before it can be confirmed.
watch(
  () => props.headSha,
  () => {
    open.value = false;
  },
);
</script>
