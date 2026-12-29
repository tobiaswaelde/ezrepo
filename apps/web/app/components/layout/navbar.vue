<template>
  <UDashboardNavbar :toggle="toggle" :ui="{ left: 'flex-1 min-w-0', right: 'gap-2' }">
    <template #left="{ sidebarCollapsed }">
      <UDashboardSidebarCollapse :aria-label="$t(sidebarCollapsed?.value ? 'sidebar.expand' : 'sidebar.collapse')" />
      <LayoutGlobalSearch />
    </template>

    <template #right>
      <LayoutUserMenu />
    </template>
  </UDashboardNavbar>
</template>

<script setup lang="ts">
/** On a phone, guides point to this button because the navigation itself is hidden. */
const toggle = { color: 'neutral', 'data-guide': 'navigation' } as const;
</script>
