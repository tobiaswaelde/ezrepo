<template>
  <!-- A page can contain several local tables, so they do not react to shortcuts. -->
  <div class="flex items-center gap-1.5" data-guide="table-tools">
    <QTableSorting v-if="sortFields.length" v-model:sorting="sorting" :fields="sortFields" :shortcuts="!table.local" />
    <QTableFiltering
      v-if="filterFields.length"
      v-model:filtering="filtering"
      :fields="filterFields"
      :shortcuts="!table.local"
    />
    <QTableGrouping
      v-if="groupFields.length"
      v-model:grouping="grouping"
      :fields="availableGroupFields"
      :shortcuts="!table.local"
    />
    <QTableOptions
      v-if="!table.local"
      v-model:column-order="columnOrder"
      v-model:column-pinning="pinning"
      v-model:invisible-columns="columnVisibility"
      :columns="columns"
      shortcuts
    />
  </div>
</template>

<script setup lang="ts" generic="TItem extends Record<string, unknown> & { id: string }">
import type { ColumnDefinition, FilterField, SortingField } from '@querry-kit/nuxt-ui/types';
import { computed } from 'vue';

import { type DataTable, maxGroupingLevels } from '~/composables/api/data-table';

const {
  filterFields = [],
  sortFields = [],
  table,
} = defineProps<{
  filterFields?: FilterField[];
  sortFields?: SortingField[];
  table: DataTable<TItem>;
}>();

const { columnOrder, columnPinning, columnVisibility, filtering, groupFields, grouping, sorting } = table;
// The menu only reads the identifier and the header of a column.
const columns = computed(() => table.columnDefinition.value as ColumnDefinition[]);
const availableGroupFields = computed(() =>
  groupFields.value.map(({ hidden, label, value }) => ({
    disabled: hidden || grouping.value.length >= maxGroupingLevels,
    label,
    value,
  })),
);
const pinning = computed({
  get: () => ({ left: columnPinning.value.left, right: columnPinning.value.right }),
  set: (value: { left?: string[]; right?: string[] }) => {
    columnPinning.value = value as Record<string, string[]>;
  },
});
</script>
