<template>
  <UDashboardNavbar :ui="{ left: 'flex-1 min-w-0', right: 'gap-2' }">
    <template #left="{ sidebarCollapsed }">
      <UDashboardSidebarCollapse :aria-label="$t(sidebarCollapsed?.value ? 'sidebar.expand' : 'sidebar.collapse')" />
      <LayoutGlobalSearch />
    </template>

    <template #right>
      <LayoutUserMenu />
    </template>
  </UDashboardNavbar>
</template>
