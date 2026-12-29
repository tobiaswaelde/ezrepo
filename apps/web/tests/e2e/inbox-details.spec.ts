import { expect, test } from '@playwright/test';

import { createItem, mockInbox } from './inbox.fixture';

const createItems = () => [
  createItem('item-42', { title: 'Export orders as CSV' }),
  createItem('item-41', { kind: 'PULL_REQUEST', title: 'Load product images later' }),
  createItem('item-17', { repositoryId: 'repository-2', repositoryName: 'api', title: 'Rate limit for the sign-in' }),
];

test.describe('wide screens', () => {
  test.use({ viewport: { height: 900, width: 1440 } });

  test('show the first entry beside the list', async ({ page }, testInfo) => {
    await mockInbox(page, createItems());
    await page.goto('/inbox');

    const details = page.locator('[data-inbox-details]');
    await expect(details.getByRole('heading', { name: 'Export orders as CSV' })).toBeVisible();
    await expect(details.getByText('Description of Export orders as CSV')).toBeVisible();
    await expect(details.getByText('A semicolon works best.')).toBeVisible();
    await expect(details.getByText('Found', { exact: true })).toBeVisible();
    await expect(page.locator('[data-inbox-list] [aria-current="true"]')).toContainText('Export orders as CSV');
    await page.screenshot({ path: testInfo.outputPath('inbox-details-1440.png') });
  });

  test('open the next entry after an approval and undo it', async ({ page }) => {
    await mockInbox(page, createItems());
    await page.goto('/inbox/item-42');

    const details = page.locator('[data-inbox-details]');
    await expect(details.getByRole('heading', { name: 'Export orders as CSV' })).toBeFocused();
    await details.getByRole('button', { name: 'Approve' }).click();
    await expect(page).toHaveURL(/\/inbox\/item-41$/);
    await expect(details.getByRole('heading', { name: 'Load product images later' })).toBeFocused();
    await expect(details.getByText('feature/export')).toBeVisible();
    await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(2);

    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(3);
    await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0);
  });

  test('keep the button loading until the decision is stored', async ({ page }) => {
    await mockInbox(page, createItems());
    let respond = () => {};
    const stored = new Promise<void>((resolve) => (respond = resolve));
    await page.route('**/decisions', async (route) => {
      await stored;
      await route.fallback();
    });
    await page.goto('/inbox/item-42');
    const details = page.locator('[data-inbox-details]');
    await details.getByRole('button', { name: 'Approve' }).click();
    await expect(details.getByRole('button', { name: 'Approve' })).toBeDisabled();
    await expect(details.getByRole('button', { name: 'Reject' })).toBeDisabled();
    respond();
    await expect(page).toHaveURL(/\/inbox\/item-41$/);
  });

  test('show changed content without a decision', async ({ page }) => {
    const items = createItems();
    await mockInbox(page, items);
    await page.goto('/inbox/item-42');
    const details = page.locator('[data-inbox-details]');
    await expect(details.getByRole('heading', { name: 'Export orders as CSV' })).toBeVisible();
    Object.assign(items[0]!, { fingerprint: 'b'.repeat(64), title: 'Export orders as Excel' });
    await details.getByRole('button', { name: 'Approve' }).click();

    await expect(details.getByRole('alert')).toContainText('This entry has changed');
    await expect(details.getByRole('heading', { name: 'Export orders as Excel' })).toBeFocused();
    await expect(details.getByRole('button', { name: 'Approve' })).toBeEnabled();
    expect(items[0]!.state).toBe('NEW');
  });

  test('withdraw an approval', async ({ page }) => {
    await mockInbox(page, [createItem('item-9', { decisions: ['WITHDRAW'], state: 'APPROVED' })]);
    await page.goto('/inbox/item-9?view=IN_PROGRESS');
    const details = page.locator('[data-inbox-details]');
    await details.getByRole('button', { name: 'Withdraw approval' }).click();
    await expect(page).toHaveURL(/\/inbox\?view=IN_PROGRESS$/);
    await expect(details.getByText('Select an entry to read it.')).toBeVisible();
  });

  test('name the merge as the effect of an approval', async ({ page }) => {
    await mockInbox(page, [createItem('item-41', { kind: 'PULL_REQUEST', mergesAfterApproval: true })]);
    await page.goto('/inbox/item-41');
    const details = page.locator('[data-inbox-details]');
    await expect(details.getByText(/The runner merges it as soon as all checks have passed/)).toBeVisible();
    await details.getByRole('button', { name: 'Approve and merge' }).click();
    await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
  });

  for (const [approvalBlocker, reason] of [
    ['DRAFT', 'The pull request is a draft.'],
    ['NO_CHECKS', 'No checks are known for this commit yet.'],
  ] as const)
    test(`explain why an approval is not possible: ${approvalBlocker}`, async ({ page }) => {
      const overrides = { approvalBlocker, decisions: ['REJECT'], mergesAfterApproval: true };
      await mockInbox(page, [createItem('item-41', { kind: 'PULL_REQUEST', ...overrides })]);
      await page.goto('/inbox/item-41');
      const details = page.locator('[data-inbox-details]');
      await expect(details.getByText('Approval is not possible yet')).toBeVisible();
      await expect(details.getByText(reason)).toBeVisible();
      await expect(details.getByRole('button', { name: 'Reject' })).toBeVisible();
      await expect(details.getByRole('button', { name: /Approve/ })).toHaveCount(0);
    });

  test('show viewers no actions and link package updates', async ({ page }) => {
    await mockInbox(
      page,
      [createItem('item-41', { decisions: [], kind: 'PULL_REQUEST', updateRequestId: 'request-1' })],
      'VIEWER',
    );
    await page.goto('/inbox');
    const details = page.locator('[data-inbox-details]');
    await expect(details.getByRole('link', { name: 'Open package update' })).toHaveAttribute(
      'href',
      '/updates/request-1',
    );
    await expect(details.getByRole('button', { name: /Approve|Reject/ })).toHaveCount(0);
  });

  test('explain missing comments and load them again', async ({ page }) => {
    await mockInbox(page, createItems());
    let state = 'RATE_LIMITED';
    await page.route('**/comments', (route) =>
      route.fulfill({ json: { comments: [], state, truncated: state === 'AVAILABLE' } }),
    );
    await page.goto('/inbox');
    const details = page.locator('[data-inbox-details]');
    await expect(details.getByText('The provider limits requests at the moment. Try again later.')).toBeVisible();
    state = 'AVAILABLE';
    await details.getByRole('button', { name: 'Try again' }).click();
    await expect(details.getByText('There are no comments yet.')).toBeVisible();
    await expect(details.getByText(/Not all comments are shown/)).toBeVisible();
  });
});

for (const width of [360, 768]) {
  test.describe(`${width} pixels`, () => {
    test.use({ viewport: { height: 780, width } });

    test('open an entry as a page and return to the same position', async ({ page }, testInfo) => {
      const items = Array.from({ length: 20 }, (_, index) => createItem(`item-${index + 1}`));
      items[14]!.issue!.body = `${'A long description. '.repeat(120)}\n\n\`${'wide'.repeat(60)}\``;
      await mockInbox(page, items);
      await page.goto('/inbox');
      const list = page.locator('[data-inbox-list]');
      const link = list.getByRole('link', { name: /Issue #15 / });
      await link.scrollIntoViewIfNeeded();
      const position = await list.evaluate((element) => element.scrollTop);
      expect(position).toBeGreaterThan(0);
      await link.click();

      const details = page.locator('[data-inbox-details]');
      await expect(details.getByRole('heading', { name: 'Item 15' })).toBeFocused();
      await expect(list).toBeHidden();
      for (const name of ['Approve', 'Reject']) {
        const button = details.getByRole('button', { name });
        await expect(button).toBeInViewport({ ratio: 1 });
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: testInfo.outputPath(`inbox-details-${width}.png`) });

      await details.getByRole('link', { name: 'Inbox' }).click();
      await expect(link).toBeFocused();
      expect(await list.evaluate((element) => element.scrollTop)).toBe(position);
      await link.click();
      await expect(details.getByRole('heading', { name: 'Item 15' })).toBeFocused();
      await page.goBack();
      await expect(link).toBeFocused();
    });

    test('return to the list after a decision', async ({ page }) => {
      await mockInbox(page, createItems());
      await page.goto('/inbox');
      await page.getByRole('link', { name: /Export orders as CSV/ }).click();
      await page.locator('[data-inbox-details]').getByRole('button', { name: 'Reject' }).click();
      await expect(page).toHaveURL(/\/inbox$/);
      await expect(page.locator('[data-inbox-list]').getByRole('link')).toHaveCount(2);
      await expect(page.getByRole('button', { name: 'Undo' })).toBeVisible();
    });
  });
}

for (const [locale, texts] of [
  ['en', { failed: 'The pull request was not merged', retry: 'Start again' }],
  ['de', { failed: 'Der Pull Request wurde nicht zusammengeführt', retry: 'Neu starten' }],
] as const)
  test(`starts a failed merge again in ${locale}`, async ({ page }, testInfo) => {
    const failed = {
      decisions: ['RETRY', 'REJECT'],
      kind: 'PULL_REQUEST',
      mergesAfterApproval: true,
      state: 'FAILED',
      stateReason: 'CONFLICT',
    };
    await page.context().addCookies([{ name: 'ezrepo-locale', url: 'http://127.0.0.1:3000', value: locale }]);
    await mockInbox(page, [createItem('item-41', failed)]);
    await page.goto('/inbox/item-41');
    const details = page.locator('[data-inbox-details]');
    for (const width of [360, 768, 1440]) {
      await page.setViewportSize({ height: 900, width });
      await expect(details.getByText(texts.failed)).toBeVisible();
      await expect(details.getByRole('button', { name: texts.retry })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
      await page.screenshot({ path: testInfo.outputPath(`failed-merge-${locale}-${width}.png`) });
    }
    await details.getByRole('button', { name: texts.retry }).click();
    await expect(page).toHaveURL(/\/inbox(?:\?.*)?$/);
  });

test('shows the German texts on a phone', async ({ page }, testInfo) => {
  await page.setViewportSize({ height: 780, width: 360 });
  await page.context().addCookies([{ name: 'ezrepo-locale', url: 'http://127.0.0.1:3000', value: 'de' }]);
  await mockInbox(page, createItems());
  await page.goto('/inbox/item-41');
  await expect(page.getByRole('button', { name: 'Freigeben' })).toBeInViewport({ ratio: 1 });
  await page.screenshot({ path: testInfo.outputPath('inbox-details-de.png') });
});
