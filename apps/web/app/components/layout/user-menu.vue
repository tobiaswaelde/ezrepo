<template>
  <UDropdownMenu
    v-if="auth.user"
    :content="{ onCloseAutoFocus: openWindowAfterMenu }"
    :items="items"
    :ui="{ content: 'w-64' }"
  >
    <UButton
      ref="menuTrigger"
      class="gap-2"
      color="neutral"
      data-guide="user-menu"
      variant="ghost"
      :aria-label="name"
      :disabled="signingOut"
      :loading="signingOut"
      :title="name"
    >
      <CommonUserAvatar
        size="2xs"
        :avatar-updated-at="auth.user.avatarUpdatedAt"
        :first-name="auth.user.firstName"
        :last-name="auth.user.lastName"
        :user-id="auth.user.id"
        :username="auth.user.username"
      />
      <span class="hidden max-w-64 truncate text-sm sm:inline">{{ name }}</span>
    </UButton>
  </UDropdownMenu>
</template>

<script setup lang="ts">
import type { DropdownMenuItem } from '#ui/types';

import { useGuideHelp } from '~/composables/app/guide-help';
import { useLocales } from '~/composables/app/locales';
import { useShortcuts } from '~/composables/app/shortcuts';
import { useSignOut } from '~/composables/app/sign-out';
import { useThemes } from '~/composables/app/themes';
import { useAuthStore } from '~/store/auth';
import { globalShortcuts } from '~/util/shortcuts';
import { getUserDisplayName } from '~/utils/user-identity';

const auth = useAuthStore();
const name = computed(() => (auth.user ? getUserDisplayName(auth.user) : ''));
const { signingOut, signOut } = useSignOut();
const menuTrigger = useTemplateRef('menuTrigger');
/** Opens a window after the menu is closed. */
let openWindow: (() => void) | undefined;
const { open: shortcutsOpen } = useShortcuts();
const { show: showHelp } = useGuideHelp();

/** Let the dropdown restore trigger focus before the dialog captures it. */
function openWindowAfterMenu(event: Event): void {
  if (!openWindow) return;
  event.preventDefault();
  menuTrigger.value?.$el?.focus();
  void nextTick(openWindow);
  openWindow = undefined;
}

const { t } = useI18n();
const { dropdownMenuItems: localeItems } = useLocales();
const { dropdownMenuItems: themeItems } = useThemes();

const items = computed<DropdownMenuItem[]>(() => [
  {
    icon: 'i-lucide-settings',
    label: t('layout.settings'),
    to: '/admin/settings',
  },
  { type: 'separator' },
  {
    children: localeItems.value,
    icon: 'i-tabler-language',
    label: t('layout.language'),
  },
  {
    children: themeItems.value,
    icon: 'i-tabler-palette',
    label: t('layout.theme'),
  },
  { type: 'separator' },
  {
    icon: 'i-tabler-help-circle',
    label: t('guides.help.title'),
    onSelect: () => {
      openWindow = showHelp;
    },
  },
  {
    icon: 'i-tabler-keyboard',
    label: t('shortcuts.title'),
    kbds: [...globalShortcuts.find((shortcut) => shortcut.id === 'shortcuts')!.keys],
    onSelect: () => {
      openWindow = () => {
        shortcutsOpen.value = true;
      };
    },
  },
  {
    color: 'error',
    icon: 'i-tabler-logout',
    label: t('auth.signOut'),
    onSelect: () => {
      void signOut();
    },
  },
]);
</script>

<style lang="css">
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}

::view-transition-new(root) {
  z-index: 9999;
}

::view-transition-old(root) {
  z-index: 1;
}
</style>
