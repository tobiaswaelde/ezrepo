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
 * @param part - Part of a table instead of the whole table.
 * @returns The first visible element, or nothing if the page does not show it.
 */
export function findGuideTarget(name: string, part?: 'header' | 'row'): HTMLElement | undefined {
  // The message of an empty table is a row with a single cell.
  const suffix = part === 'header' ? ' thead' : part === 'row' ? ' tbody tr:has(> td + td)' : '';
  const elements = document.querySelectorAll<HTMLElement>(`[data-guide="${CSS.escape(name)}"]${suffix}`);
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

/** Tell whether a dialog other than the bubble of a guide is open. */
export function isDialogOpen(): boolean {
  return document.querySelector('[role="dialog"]:not([data-guide-bubble]), [role="alertdialog"]') !== null;
}

/** Wait until the closing dialog has left the page. */
export async function waitForDialog(): Promise<void> {
  for (let check = 0; check < 20 && isDialogOpen(); check += 1) await new Promise((resolve) => setTimeout(resolve, 50));
}

/**
 * Wait until a page has loaded its data. A page that takes too long is not waited for any longer.
 *
 * @param isCurrent - Whether the user is still on the page.
 * @returns A promise that resolves when a guide can start.
 */
export async function waitForPage(isCurrent: () => boolean = () => true): Promise<void> {
  const checkInterval = 100;
  const maximumChecks = 150;
  let readyChecks = 0;
  // Pages show their placeholders shortly after the change of the address, so one check is not enough.
  for (let check = 0; check < maximumChecks && readyChecks < 4 && isCurrent(); check += 1) {
    await new Promise((resolve) => setTimeout(resolve, checkInterval));
    readyChecks = document.querySelector('[data-page-content]') && !isPageLoading() ? readyChecks + 1 : 0;
  }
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
