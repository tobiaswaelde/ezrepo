/** Global shortcuts shared by the shell handlers and keyboard-shortcuts dialog. */
export const globalShortcuts = [
  { id: 'search', keys: ['/'], action: 'commandPalette.open', scope: 'shortcuts.global' },
  { id: 'palette', keys: ['meta', 'k'], action: 'commandPalette.open', scope: 'shortcuts.global' },
  { id: 'shortcuts', keys: ['?'], action: 'shortcuts.toggle', scope: 'shortcuts.global' },
] as const;

type ShortcutHandler = (() => void) | { handler: () => void; usingInput: boolean };

/** Build Nuxt UI bindings directly from the displayed shortcut definitions. */
export function createShortcutBindings<
  THandlers extends Partial<Record<(typeof globalShortcuts)[number]['id'], ShortcutHandler>>,
>(handlers: THandlers): Record<string, NonNullable<THandlers[keyof THandlers]>> {
  return Object.fromEntries(
    globalShortcuts.flatMap((shortcut) => {
      const handler = handlers[shortcut.id];
      return handler ? [[shortcut.keys.join('_'), handler]] : [];
    }),
  ) as Record<string, NonNullable<THandlers[keyof THandlers]>>;
}
