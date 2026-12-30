import { computed, nextTick } from 'vue';

import type { CommandPaletteItem } from '#ui/types';
import { useGuideHelp } from '~/composables/app/guide-help';
import { useSetupGuide } from '~/composables/app/guides';
import { useLocales } from '~/composables/app/locales';
import { addDialogName } from '~/composables/app/query-dialog';
import { useShortcuts } from '~/composables/app/shortcuts';
import { useSignOut } from '~/composables/app/sign-out';
import { useThemes } from '~/composables/app/themes';
import { useAuthStore } from '~/store/auth';
import { documentationUrl } from '~/util/docs-links';
import { waitForDialog } from '~/util/guide-targets';

/** Share command-palette visibility between the global modal and navbar trigger. */
export function useCommandPalette() {
  const open = useState<boolean>('ezrepo.command-palette.open', () => false);

  return {
    close: () => {
      open.value = false;
    },
    open,
    show: () => {
      open.value = true;
    },
  };
}

/** Prefix of the entries that choose a value of an action, for example a language. */
export const commandChoicePrefix = 'choice:';

/** Provide the actions of the search that the current user can run. */
export function useCommandActions() {
  const { t } = useI18n();
  const auth = useAuthStore();
  const route = useRoute();
  const { close } = useCommandPalette();
  const { startSetup } = useSetupGuide();
  const { show: showHelp } = useGuideHelp();
  const { open: shortcutsOpen } = useShortcuts();
  const { availableLocales, handleSelectLocale, locale } = useLocales();
  const { colorMode, setTheme, themes } = useThemes();
  const { signingOut, signOut } = useSignOut();

  /** Close the search before another dialog or page takes the focus. */
  function closeBefore(action: () => unknown): () => void {
    return () => {
      close();
      void nextTick(action);
    };
  }

  /** Describe an action that opens the dialog of a page through its address. The page can use other names for it. */
  function createAddAction(
    id: string,
    path: string,
    icon: string,
    label: string,
    description: string,
    keywords: string[],
  ) {
    return {
      description,
      icon,
      id: `action:${id}`,
      keywords,
      label,
      onSelect: closeBefore(() => {
        const query = route.path === path ? route.query : {};
        return navigateTo({ path, query: { ...query, dialog: addDialogName } });
      }),
    } satisfies CommandPaletteItem;
  }

  const actions = computed<CommandPaletteItem[]>(() => [
    ...(auth.user?.role === 'SYSTEM_ADMIN'
      ? [
          {
            description: t('guides.setup.description'),
            icon: 'i-lucide-circle-play',
            id: 'action:setup',
            label: t('guides.setup.title'),
            onSelect: closeBefore(async () => {
              await waitForDialog();
              await startSetup();
            }),
          },
          createAddAction(
            'add-repository',
            '/repositories',
            'i-lucide-git-fork',
            t('repositories.add'),
            t('commandPalette.addRepositoryDescription'),
            [t('repositories.addDialogTitle')],
          ),
          createAddAction(
            'add-provider',
            '/admin/providers',
            'i-lucide-plug-zap',
            t('commandPalette.addProvider'),
            t('commandPalette.addProviderDescription'),
            [t('providers.add'), t('providers.addDialogTitle')],
          ),
          createAddAction(
            'add-channel',
            '/notifications',
            'i-lucide-bell-plus',
            t('commandPalette.addChannel'),
            t('commandPalette.addChannelDescription'),
            [t('notifications.channels.add'), t('notifications.channels.createTitle')],
          ),
        ]
      : []),
    {
      children: themes.value.map(({ label, value }) => ({
        active: colorMode.preference === value,
        id: `${commandChoicePrefix}theme:${value}`,
        label,
        onSelect: closeBefore(() => setTheme(value)),
      })),
      icon: 'i-tabler-palette',
      id: 'action:theme',
      label: t('commandPalette.changeTheme'),
      placeholder: t('commandPalette.changeTheme'),
    },
    {
      children: availableLocales.value.map(({ code, name }) => ({
        active: locale.value === code,
        id: `${commandChoicePrefix}language:${code}`,
        label: name,
        onSelect: closeBefore(() => handleSelectLocale(code)),
      })),
      icon: 'i-tabler-language',
      id: 'action:language',
      label: t('commandPalette.changeLanguage'),
      placeholder: t('commandPalette.changeLanguage'),
    },
    {
      description: t('commandPalette.showHelpDescription'),
      icon: 'i-tabler-help-circle',
      id: 'action:help',
      label: t('guides.help.title'),
      onSelect: closeBefore(showHelp),
    },
    {
      external: true,
      icon: 'i-tabler-book-2',
      id: 'action:docs',
      label: t('sidebar.docs'),
      onSelect: close,
      target: '_blank',
      to: documentationUrl,
    },
    {
      icon: 'i-tabler-keyboard',
      id: 'action:shortcuts',
      kbds: ['?'],
      label: t('commandPalette.showShortcuts'),
      onSelect: closeBefore(() => {
        shortcutsOpen.value = true;
      }),
    },
    {
      disabled: signingOut.value,
      icon: 'i-tabler-logout',
      id: 'action:sign-out',
      label: t('auth.signOut'),
      loading: signingOut.value,
      onSelect: () => void signOut().finally(close),
    },
  ]);

  return actions;
}
