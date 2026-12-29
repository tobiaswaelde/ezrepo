<template>
  <section :aria-label="name">
    <h2>
      <button
        class="sticky top-0 z-10 flex min-h-11 w-full items-center gap-2 border-b border-default bg-elevated px-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
        type="button"
        :aria-expanded="open"
        @click="open = !open"
      >
        <UIcon class="size-4 shrink-0" :name="open ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'" />
        <span class="truncate">{{ name }}</span>
        <span class="font-normal text-muted">{{ items.length }}</span>
      </button>
    </h2>
    <ul v-if="open">
      <ModulesInboxListRow
        v-for="item in items"
        :key="item.id"
        :active="item.id === activeId"
        :item="item"
        :selectable="item.decisions.includes('REJECT')"
        :selected="selectedIds.has(item.id)"
        :to="{ path: `/inbox/${item.id}`, query }"
        @update:selected="emit('select', item.id, $event)"
      />
    </ul>
  </section>
</template>

<script setup lang="ts">
import type { WorkItem } from '~/types/api/resources';

const props = defineProps<{
  activeId: string | null;
  items: WorkItem[];
  query: Record<string, string>;
  selectedIds: ReadonlySet<string>;
}>();
const emit = defineEmits<{ select: [id: string, selected: boolean] }>();
const open = ref(true);
const name = computed(() => `${props.items[0]?.repositoryOwner}/${props.items[0]?.repositoryName}`);
</script>
