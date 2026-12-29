const tabbableSelector = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
].join(',');

/** Tell whether an element has a place on the page. */
export function isVisibleElement(element: Element): boolean {
  return element.isConnected && element.getClientRects().length > 0;
}

/**
 * Find the visible element that a guide explains.
 *
 * @param name - Value of `data-guide` on the element.
 * @returns The first visible element, or nothing if the page does not show it.
 */
export function findGuideTarget(name: string): HTMLElement | undefined {
  const elements = document.querySelectorAll<HTMLElement>(`[data-guide="${CSS.escape(name)}"]`);
  return [...elements].find(isVisibleElement);
}

/** Find the bubble of the playing guide. */
export function findGuideBubble(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-guide-bubble]');
}

/** Tell whether the page still shows placeholders for data that it loads. */
export function isPageLoading(): boolean {
  return document.querySelector('[data-page-content] [aria-busy="true"]') !== null;
}

/** List the elements of an area that the Tab key can reach, including the area itself. */
export function getTabbableElements(area: HTMLElement): HTMLElement[] {
  return [area, ...area.querySelectorAll<HTMLElement>(tabbableSelector)].filter(
    (element) => element.matches(tabbableSelector) && element.tabIndex >= 0 && isVisibleElement(element),
  );
}

/**
 * Mark a dialog as target of a guide. Dialogs accept attributes only through their content options.
 *
 * @param name - Value of `data-guide` on the dialog.
 * @returns Content options for the dialog.
 */
export function createDialogTarget(name: string): object {
  return { 'data-guide': name };
}
