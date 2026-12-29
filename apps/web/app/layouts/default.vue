<template>
  <UDashboardGroup storage="local" storage-key="ezrepo" unit="rem">
    <a
      class="sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[9999] focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-inverted focus:outline-none"
      href="#main-content"
    >
      {{ t('layout.skipToContent') }}
    </a>

    <LayoutSidebar />

    <div class="flex min-w-0 flex-1 flex-col">
      <UDashboardPanel
        id="main"
        class="min-h-0"
        :ui="{ body: usesFullWidthContent ? 'overflow-hidden p-0!' : 'overflow-y-auto p-0!' }"
      >
        <template #header>
          <LayoutNavbar />
          <div class="shrink-0 border-b border-default p-4 empty:hidden sm:px-6"><LayoutDatabaseUpdateBanner /></div>
        </template>

        <template #body>
          <main
            id="main-content"
            tabindex="-1"
            :class="[
              'w-full',
              usesFullWidthContent
                ? 'flex min-h-0 flex-1 flex-col overflow-hidden'
                : 'mx-auto max-w-7xl p-4 sm:p-6 lg:p-8',
            ]"
          >
            <slot />
          </main>
        </template>
      </UDashboardPanel>

      <LayoutApiStatusBar />
    </div>

    <LayoutCommandPalette />
    <CommonDialogsShortcuts />
    <LayoutChangelogDialog v-model:open="changelogOpen" />
    <ModulesGuidesHelpDialog />
    <ModulesGuidesPlayer />
  </UDashboardGroup>
</template>

<script setup lang="ts">
import { onMounted, type Ref } from 'vue';
import { useCommandPalette } from '~/composables/app/command-palette';
import { useShortcuts } from '~/composables/app/shortcuts';
import { useSettingsStore } from '~/store/settings';
import { createShortcutBindings } from '~/util/shortcuts';

const { t } = useI18n();
const route = useRoute();
const usesFullWidthContent = computed(() => route.meta.fullWidth === true);
const settings = useSettingsStore();
const changelogOpen = useState('changelog-open', () => false);

const { open: paletteOpen } = useCommandPalette();
const { open: shortcutsOpen } = useShortcuts();

/** Open or close a window with its shortcut, unless another dialog is open. */
function toggleWindow(isOpen: Ref<boolean>): void {
  if (isOpen.value || !document.querySelector('[role="dialog"], [role="alertdialog"]')) isOpen.value = !isOpen.value;
}

defineShortcuts(
  createShortcutBindings({
    palette: { handler: () => toggleWindow(paletteOpen), usingInput: true },
    search: () => toggleWindow(paletteOpen),
    shortcuts: () => toggleWindow(shortcutsOpen),
  }),
);

onMounted(() => {
  void settings.load();
});
</script>
