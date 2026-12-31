/** Elements with an own reaction to a click. */
const controls = 'a, button, input, label, select, textarea, [contenteditable], [role="button"], [role="checkbox"]';

/**
 * Open the item of a table row with a click on a free area of the row.
 *
 * A row takes part when it contains a link with the attribute `data-row-link`. The link stays the only element for the
 * keyboard and screen readers.
 *
 * @returns Listeners for an element around the table.
 */
export function useRowLink() {
  /** Return the marked link of the row below the pointer, unless a control was used. */
  function findLink({ target }: MouseEvent): HTMLAnchorElement | null {
    if (!(target instanceof Element) || target.closest(controls)) return null;
    return target.closest('tbody tr')?.querySelector<HTMLAnchorElement>('a[data-row-link]') ?? null;
  }

  function openInNewTab(link: HTMLAnchorElement): void {
    window.open(link.href, '_blank', 'noopener');
  }

  /** Follow the link, or open it in a new tab like a link would do. */
  function onClick(event: MouseEvent): void {
    if (event.defaultPrevented || event.shiftKey || event.altKey) return;
    const link = findLink(event);
    if (!link || window.getSelection()?.isCollapsed === false) return;
    if (event.ctrlKey || event.metaKey) openInNewTab(link);
    else link.click();
  }

  /** Open a new tab with the middle mouse button. */
  function onAuxclick(event: MouseEvent): void {
    if (event.button !== 1 || event.defaultPrevented) return;
    const link = findLink(event);
    if (link) openInNewTab(link);
  }

  /** Keep the middle mouse button from starting the automatic scrolling of the browser. */
  function onMousedown(event: MouseEvent): void {
    if (event.button === 1 && findLink(event)) event.preventDefault();
  }

  return { onAuxclick, onClick, onMousedown };
}
