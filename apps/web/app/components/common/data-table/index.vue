<template>
  <!-- Long content above the rows scrolls with the page instead of hiding the rows. -->
  <div
    data-table
    data-guide="table"
    class="flex min-w-0 flex-1 flex-col"
    :aria-busy="loading"
    :class="table.local ? 'min-h-0' : 'min-h-80'"
    v-on="rowLinkListeners"
  >
    <QTableGrouped
      :available-columns="availableColumns"
      :columns="visibleColumns"
      :flexible-column="flexibleColumn"
      :get-id="getId"
      :label="label"
      :table="view"
      :ui="{
        th: 'first:pl-6 whitespace-nowrap',
        tr: 'bg-default has-data-row-link:cursor-pointer has-data-row-link:hover:bg-elevated',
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
        <CellContent v-if="slots[`${field}-cell`]" :item="item" :render="slots[`${field}-cell`]!" />
        <template v-else>{{ item[field] }}</template>
        <span v-if="itemLink?.(item)" hidden :data-row-link="itemLink(item)" />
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
        <!-- An empty slot would show the default pagination. -->
        <span v-if="table.local" hidden />
        <CommonDataTableGroupFooter v-else-if="pagination.path.length" :pagination="pagination" />
        <CommonDataTableFooter v-else :table="table" />
      </template>
      <template #group-footer>
        <span v-if="table.local" hidden />
        <CommonDataTableFooter v-else :table="table" />
      </template>
    </QTableGrouped>
  </div>
</template>

<script setup lang="ts" generic="TItem extends Record<string, unknown> & { id: string }">
import type { GroupedTableColumn } from '@querry-kit/nuxt-ui/types';
import { computed, defineComponent, type PropType, type VNode } from 'vue';

import type { DataTable } from '~/composables/api/data-table';
import { useRowLink } from '~/composables/app/row-link';

const { itemLink, table } = defineProps<{
  empty: string;
  /** Column that takes the free space while the rows are grouped. */
  flexibleColumn?: string;
  /**
   * Address in ezRepo that a click on the row opens. The row must also contain a link to it, because rows are not
   * available to keyboards and screen readers.
   */
  itemLink?: (item: TItem) => string | undefined;
  label: string;
  table: DataTable<TItem>;
  ui?: Record<string, string>;
}>();

const slots = defineSlots<{
  [name: `${string}-cell`]: (props: { item: TItem }) => VNode[];
  [name: `${string}-header`]: (props: { items?: unknown; label?: string }) => VNode[];
  leading?: (props: { item?: TItem; node?: unknown }) => VNode[];
}>();

/** Content of one cell. As a component, it stays as it is while further rows load. */
const CellContent = defineComponent({
  props: {
    item: { required: true, type: Object as PropType<TItem> },
    render: { required: true, type: Function as PropType<(props: { item: TItem }) => VNode[]> },
  },
  setup: (props) => () => props.render({ item: props.item }),
});

const { n } = useI18n();
const rowLinkListeners = useRowLink();
const { columnDefinition, columns, error, groupFields, loading } = table;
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
