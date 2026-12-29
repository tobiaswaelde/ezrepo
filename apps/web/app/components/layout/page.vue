<template>
  <section class="flex min-h-0 min-w-0 flex-1 flex-col" data-page-shell>
    <UDashboardToolbar
      class="shrink-0 border-b border-default px-4 py-2"
      data-page-toolbar
      :ui="{ left: 'min-w-0 overflow-hidden', right: 'shrink-0' }"
    >
      <template #left>
        <UBreadcrumb :items="breadcrumbs" />
      </template>

      <template v-if="$slots.actions" #right>
        <slot name="actions" />
      </template>
    </UDashboardToolbar>

    <UDashboardToolbar v-if="$slots.navigation" data-page-navigation>
      <slot name="navigation" />
    </UDashboardToolbar>

    <div data-page-content :class="contentClasses">
      <h1 class="sr-only">{{ title }}</h1>

      <div data-page-alerts :class="alertClasses">
        <slot name="alerts" />
        <LayoutPageErrors />
      </div>

      <slot />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, defineProps, withDefaults } from 'vue';

interface PageBreadcrumbItem {
  icon?: string;
  label: string;
  to?: string;
}

const props = withDefaults(
  defineProps<{
    breadcrumbs: PageBreadcrumbItem[];
    fullWidth?: boolean;
    padded?: boolean;
    title: string;
  }>(),
  { fullWidth: false, padded: true },
);

// Pages without padding separate their messages with a border instead of the spacing between sections.
const alertClasses = computed(() => [
  'shrink-0 space-y-4 empty:hidden',
  props.padded ? undefined : 'border-b border-default p-4 sm:px-6',
]);
const contentClasses = computed(() => {
  if (!props.padded) return 'flex min-h-0 min-w-0 w-full flex-1 flex-col overflow-y-auto';

  return [
    'min-h-0 w-full flex-1 space-y-6 overflow-y-auto p-4 sm:p-6 lg:p-8',
    // Padding instead of a maximum width keeps the scrollbar at the edge of the window.
    props.fullWidth ? undefined : 'lg:px-[max(2rem,calc(50%-38rem))]',
  ];
});
</script>
