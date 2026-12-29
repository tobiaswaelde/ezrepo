import { expect, test } from '@playwright/test';

import { createItem, mockInbox } from './inbox.fixture';

/** Two repositories with entries in all views. */
function createItems() {
  const api = { repositoryId: 'repository-2', repositoryName: 'api' };
  return [
    createItem('item-42', { title: 'Export orders as CSV' }),
    createItem('item-41', { kind: 'PULL_REQUEST', title: 'Load product images later' }),
    createItem('item-17', { ...api, title: 'Rate limit for the sign-in' }),
    createItem('item-9', { ...api, decisions: ['WITHDRAW'], state: 'APPROVED', title: 'Approved earlier' }),
  ];
}

test('groups the entries by repository and collapses groups', async ({ page }) => {
  await mockInbox(page, createItems());
  await page.goto('/inbox');

  const list = page.locator('[data-inbox-list]');
  await expect(list.getByRole('button', { name: 'example/shop 2' })).toBeVisible();
  await expect(list.getByRole('link', { name: /Issue #42 New .*Export orders as CSV.*Description/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Inbox' }).first()).toContainText('3');
  await list.getByRole('button', { name: 'example/shop 2' }).click();
  await expect(list.getByRole('link')).toHaveCount(1);
});

test('keeps the view and filters after a reload', async ({ page }) => {
  await mockInbox(page, createItems());
  await page.goto('/inbox');

  await page.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Issues' }).click();
  await page.getByRole('combobox', { name: 'Repository' }).click();
  await page.getByRole('option', { name: 'example/api' }).click();
  const list = page.locator('[data-inbox-list]');
  await expect(list.getByRole('link')).toHaveCount(1);
  await page.getByRole('tab', { name: /In progress/ }).click();
  await expect(list.getByRole('link', { name: /Approved earlier/ })).toBeVisible();
  await expect(page).toHaveURL(/\/inbox\?view=IN_PROGRESS&kind=ISSUE&repository=repository-2$/);
  await page.reload();
  await expect(list.getByRole('link', { name: /Approved earlier/ })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Repository' })).toHaveText('example/api');
});

test('explains an empty inbox and an empty filter', async ({ page }) => {
  await mockInbox(page, [createItem('item-1')]);
  await page.goto('/inbox?kind=PULL_REQUEST');
  await expect(page.getByText('No entries match these filters.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(1);
  await page.getByRole('tab', { name: /In progress/ }).click();
  await expect(page.getByText('Nothing is in progress.')).toBeVisible();
});

test('rejects several entries together', async ({ page }) => {
  await mockInbox(page, createItems());
  await page.goto('/inbox');
  await page.getByRole('checkbox', { name: 'Select Export orders as CSV' }).click();
  await page.getByRole('checkbox', { name: 'Select Rate limit for the sign-in' }).click();
  await expect(page.getByText('2 selected')).toBeVisible();
  await page.getByRole('button', { exact: true, name: 'Reject' }).first().click();
  await expect(page.getByText('Rejected: 2').first()).toBeVisible();
  await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(1);
});

test('moves between entries with the keyboard', async ({ page }) => {
  await mockInbox(page, createItems());
  await page.goto('/inbox');
  const rows = page.locator('[data-inbox-row]');
  await rows.first().focus();
  await page.keyboard.press('ArrowDown');
  await expect(rows.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(rows.first()).toBeFocused();
  await rows.nth(2).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/inbox\/item-17$/);
});

test('fits a narrow phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ height: 780, width: 360 });
  await mockInbox(page, createItems());
  await page.goto('/inbox');
  await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(3);
  await page.screenshot({ path: testInfo.outputPath('inbox-list-360.png') });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

for (const [locale, label] of [
  ['en', 'Needs decision'],
  ['de', 'Zu entscheiden'],
] as const)
  for (const width of [360, 768, 1440])
    test(`shows the views with large counts in ${locale} at ${width} pixels`, async ({ page }, testInfo) => {
      await page.setViewportSize({ height: 780, width });
      await page.context().addCookies([{ name: 'ezrepo-locale', url: 'http://127.0.0.1:3000', value: locale }]);
      await mockInbox(page, createItems());
      await page.route('**/api/v1/work-items/summary', (route) =>
        route.fulfill({ json: { finished: 1234, inProgress: 27, needsDecision: 128 } }),
      );
      await page.goto('/inbox');
      const tabs = page.getByRole('tab');
      await expect(tabs).toHaveText([/128/, /27/, /1234/]);
      await expect(tabs.first()).toContainText(label);
      for (const tab of await tabs.all()) {
        await tab.click();
        await expect(tab).toHaveAttribute('aria-selected', 'true');
        const tabBox = (await tab.boundingBox())!;
        for (const text of await tab.locator('span span span').all()) {
          const box = (await text.boundingBox())!;
          expect(box.x).toBeGreaterThanOrEqual(tabBox.x);
          expect(box.x + box.width).toBeLessThanOrEqual(tabBox.x + tabBox.width);
          expect(await text.evaluate((element) => element.scrollWidth <= element.offsetWidth)).toBe(true);
        }
      }
      const list = (await page.getByRole('tablist').boundingBox())!;
      const pane = (await page.getByRole('tablist').locator('xpath=../..').boundingBox())!;
      expect(Math.round(list.x - pane.x)).toBe(Math.round(pane.x + pane.width - list.x - list.width));
      await tabs.nth(1).focus();
      await page.keyboard.press('ArrowLeft');
      await expect(tabs.first()).toBeFocused();
      await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(3);
      await page.screenshot({
        animations: 'disabled',
        path: testInfo.outputPath(`inbox-views-${locale}-${width}.png`),
      });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    });
