<template>
  <!-- Long content above the rows scrolls with the page instead of hiding the rows. -->
  <div data-table class="flex min-w-0 flex-1 flex-col" :class="table.local ? 'min-h-0' : 'min-h-80'">
    <QTableGrouped
      :available-columns="availableColumns"
      :columns="visibleColumns"
      :flexible-column="flexibleColumn"
      :get-id="getId"
      :label="label"
      :table="view"
      :ui="{
        th: 'first:pl-6 whitespace-nowrap',
        tr: 'bg-default',
        td: 'first:pl-6 data-pinned:bg-inherit',
        ...ui,
      }"
    >
      <template #column-header="{ field, label: header }">
        <slot :name="`${field}-header`" :label="header">
          <span v-if="field === 'actions'" class="flex justify-end">{{ header }}</span>
          <template v-else>{{ header }}</template>
        </slot>
      </template>
      <template #cell="{ field, item }">
        <slot :item="item" :name="`${field}-cell`">{{ item[field] }}</slot>
      </template>
      <template #group-toggle="{ node, triggerProps }">
        <button
          class="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-md py-1 text-start text-sm font-medium focus-visible:outline-2 focus-visible:outline-primary"
          v-bind="triggerProps"
          :aria-label="
            $t('querrykit.table.grouping.rowLabel', {
              countLabel: $t('querrykit.table.grouping.count', { formattedCount: n(node.count) }, node.count),
              label: table.groupLabel(node),
            })
          "
        >
          <UIcon
            aria-hidden="true"
            class="size-4 shrink-0"
            :name="node.expanded ? 'i-lucide-chevron-down' : 'i-lucide-chevron-right'"
          />
          <span class="min-w-0 wrap-anywhere whitespace-normal">{{ table.groupLabel(node) }}</span>
          <UBadge color="neutral" size="sm" variant="subtle">{{ n(node.count) }}</UBadge>
        </button>
      </template>
      <template v-if="$slots.leading" #leading="{ item, node }">
        <slot name="leading" :item="item" :node="node" />
      </template>
      <template v-if="$slots['leading-header']" #leading-header="{ items }">
        <slot name="leading-header" :items="items" />
      </template>
      <template #empty>
        <p class="py-6 text-center text-sm text-muted">{{ error ? $t('pageErrors.unavailable') : empty }}</p>
      </template>
      <template #pagination="pagination">
        <CommonDataTableGroupFooter v-if="pagination.path.length" :pagination="pagination" />
        <CommonDataTableFooter v-else-if="!table.local" :table="table" />
      </template>
      <template #group-footer>
        <CommonDataTableFooter v-if="!table.local" :table="table" />
      </template>
    </QTableGrouped>
  </div>
</template>

<script setup lang="ts" generic="TItem extends Record<string, unknown> & { id: string }">
import type { GroupedTableColumn } from '@querry-kit/nuxt-ui/types';
import { computed } from 'vue';

import type { DataTable } from '~/composables/api/data-table';

const { table } = defineProps<{
  empty: string;
  /** Column that takes the free space while the rows are grouped. */
  flexibleColumn?: string;
  label: string;
  table: DataTable<TItem>;
  ui?: Record<string, string>;
}>();

const { n } = useI18n();
const { columnDefinition, columns, error, groupFields } = table;
const view = {
  ...table,
  // Pages show their failures in one common message, so the table only stops loading.
  root: new Proxy(table.root, {
    get(target, key) {
      if (key === 'error') return undefined;
      if (key === 'hasMore') return target.hasMore && !target.error;
      return Reflect.get(target, key) as unknown;
    },
  }),
};
const visibleColumns = computed(() => columns.value.map(toRendererColumn));
const availableColumns = computed(() => [
  ...columnDefinition.value.map(toRendererColumn),
  // Fields without a column get one while they group the table.
  ...groupFields.value
    .filter(({ value }) => !columnDefinition.value.some(({ id }) => id === value))
    .map(({ label, value }) => ({ header: label, id: value, sortable: false, width: 200 })),
]);

/** Keep the properties of a column that the renderer supports. */
function toRendererColumn(column: { header?: unknown; id?: string; width?: unknown }): GroupedTableColumn {
  return {
    header: typeof column.header === 'string' ? column.header : '',
    id: column.id ?? '',
    sortable: false,
    ...(typeof column.width === 'number' ? { width: column.width } : {}),
  };
}

/** Identify a row across batches. */
function getId(item: TItem): string {
  return item.id;
}
</script>
