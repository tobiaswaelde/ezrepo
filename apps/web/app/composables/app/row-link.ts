const controls =
  'a, button, input, label, select, summary, textarea, [contenteditable], [role="button"], [role="checkbox"], [role="switch"]';

/** Attribute of a hidden element in each cell that contains the address of the item. */
export const rowLinkAttribute = 'data-row-link';

/**
 * Find the address of the item whose row was clicked.
 *
 * Clicks on a control, next to a checkbox, or at the end of a text selection belong to these and open nothing.
 *
 * @param event - Click inside of a table.
 * @returns The address, or undefined when the click must not open an item.
 */
export function getRowLink(event: MouseEvent): string | undefined {
  const { target } = event;
  if (event.defaultPrevented || !(target instanceof Element) || target.closest(controls)) return undefined;
  if (target.closest('td')?.querySelector('[role="checkbox"], input[type="checkbox"]')) return undefined;
  const row = target.closest('tbody tr');
  const link = row?.querySelector(`[${rowLinkAttribute}]`)?.getAttribute(rowLinkAttribute);
  if (!row || !link) return undefined;
  const selection = window.getSelection();
  return selection?.toString() && selection.containsNode(row, true) ? undefined : link;
}

/**
 * Open the item of a clicked row like a link.
 *
 * The real link in the row remains the way for keyboards and screen readers, so rows get no role and no tab stop.
 *
 * @returns Listeners for the element that contains the table.
 */
export function useRowLink(): Record<'auxclick' | 'click' | 'mousedown', (event: MouseEvent) => void> {
  const router = useRouter();

  function openTab(link: string): void {
    window.open(router.resolve(link).href, '_blank', 'noopener');
  }

  return {
    auxclick: (event) => {
      const link = event.button === 1 ? getRowLink(event) : undefined;
      if (link) openTab(link);
    },
    click: (event) => {
      // Shift extends a text selection, and Alt downloads links in some browsers.
      const link = event.shiftKey || event.altKey ? undefined : getRowLink(event);
      if (!link) return;
      if (event.ctrlKey || event.metaKey) openTab(link);
      else void router.push(link);
    },
    mousedown: (event) => {
      // Some systems start scrolling with the middle button.
      if (event.button === 1 && getRowLink(event)) event.preventDefault();
    },
  };
}
