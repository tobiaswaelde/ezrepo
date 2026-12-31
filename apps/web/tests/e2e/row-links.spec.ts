import { expect, test, type Locator, type Page } from '@playwright/test';

import { createItem } from './inbox.fixture';
import { group, groupBy, mockTable, type TableRow } from './tables.fixture';
import { mockWorkspace, repository, securityAlert } from './workspace.fixture';

const update = {
  activeRequestId: 'request-1',
  activeRequestState: 'CHECKING',
  createdAt: '2026-12-27T01:00:00.000Z',
  currentVersion: '1.0.0',
  fixesSecurityAlert: false,
  id: 'update-1',
  manager: 'npm',
  manifest: 'package.json',
  newVersion: '1.0.1',
  packageName: 'vite',
  repositoryId: 'repository-1',
  repositoryName: 'ezrepo',
  repositoryOwner: 'tobiaswaelde',
  updateType: 'PATCH',
};
const tables = [
  {
    cell: 'example/shop',
    endpoint: 'issues',
    item: { ...createItem('item-1').issue, id: 'issue-1' },
    path: '/issues',
    target: '/issues/issue-1',
  },
  {
    cell: 'example/shop',
    endpoint: 'pull-requests',
    item: { ...createItem('item-2', { kind: 'PULL_REQUEST' }).pullRequest, id: 'pull-request-1' },
    path: '/pull-requests',
    target: '/pull-requests/pull-request-1',
  },
  {
    cell: 'tobiaswaelde/ezrepo',
    endpoint: 'security-alerts',
    item: securityAlert,
    path: '/alerts/dependencies',
    target: '/alerts/alert-1',
  },
  {
    cell: 'tobiaswaelde',
    endpoint: 'repositories',
    item: { ...repository, members: [], workflowRunCount: 0 },
    path: '/repositories',
    target: '/repositories/repository-1',
  },
  {
    cell: 'tobiaswaelde/ezrepo',
    endpoint: 'package-updates',
    item: update,
    path: '/updates',
    target: '/updates/request-1',
  },
];
const issues = tables[0]!;

/** Open a table with the given rows and return the cell with the repository of the first row. */
async function openTable(
  page: Page,
  { cell, endpoint, item, path }: (typeof tables)[number],
  items: TableRow[] = [item],
): Promise<Locator> {
  await mockWorkspace(page);
  await mockTable(page, endpoint, { rows: items });
  await page.goto(path);
  return page.locator('[data-table]').getByRole('cell', { exact: true, name: cell }).first();
}

for (const table of tables)
  test(`opens the item of a row in ${table.path}`, async ({ page }) => {
    const cell = await openTable(page, table);
    await expect(cell).toHaveCSS('cursor', 'pointer');
    await expect(page.locator('tbody tr').first()).not.toHaveAttribute('tabindex');
    await cell.click();
    await expect(page).toHaveURL(new RegExp(`${table.target}$`));
  });

for (const { name, options } of [
  { name: 'Ctrl', options: { modifiers: ['Control'] } },
  { name: 'Cmd', options: { modifiers: ['Meta'] } },
  { name: 'the middle button', options: { button: 'middle' } },
] as const)
  test(`opens a new tab with ${name}`, async ({ context, page }) => {
    const cell = await openTable(page, issues);
    const opened = context.waitForEvent('page');
    await cell.click({ ...options, modifiers: 'modifiers' in options ? [...options.modifiers] : undefined });
    await expect.poll(async () => (await opened).url()).toMatch(/\/issues\/issue-1$/);
    await expect(page).toHaveURL(/\/issues$/);
    expect(context.pages()).toHaveLength(2);
  });

test('keeps the behavior of links, controls, and selected text', async ({ context, page }) => {
  const cell = await openTable(page, issues);
  const { height, width, x, y } = (await cell.boundingBox())!;
  await page.mouse.move(x + 18, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width - 18, y + height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).not.toBe('');
  await expect(page).toHaveURL(/\/issues$/);

  await context.route('https://github.test/**', (route) => route.fulfill({ body: 'provider' }));
  const opened = context.waitForEvent('page');
  await page.locator('tbody').getByRole('link', { name: 'Open in provider' }).click();
  await opened;
  await expect(page).toHaveURL(/\/issues$/);
  expect(context.pages()).toHaveLength(2);

  await page.locator('tbody').getByRole('link', { name: 'Item 1' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/issues\/issue-1$/);
});

test('opens the item while the column with its link is hidden', async ({ page }) => {
  const cell = await openTable(page, issues);
  await page.getByRole('button', { name: 'Table options' }).click();
  await page.getByRole('switch', { name: 'Toggle column visibility: Title' }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('tbody').getByRole('link', { name: 'Item 1' })).toHaveCount(0);
  await cell.click();
  await expect(page).toHaveURL(/\/issues\/issue-1$/);
});

test('ignores rows without a page', async ({ page }) => {
  const table = tables.at(-1)!;
  const cell = await openTable(page, table, [{ ...update, activeRequestId: null, activeRequestState: null }]);
  await expect(cell).not.toHaveCSS('cursor', 'pointer');
  await cell.click();
  await expect(page).toHaveURL(/\/updates$/);
});

test('opens and closes a group with a click on its row and opens the item in it', async ({ page }) => {
  await openTable(page, issues);
  await groupBy(page, 'State');
  const toggle = group(page, 'Open', 1);
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await page.locator('tbody tr').first().getByRole('cell').last().click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page).toHaveURL(/\/issues$/);

  await page.locator('tbody').getByRole('cell', { exact: true, name: issues.cell }).click();
  await expect(page).toHaveURL(/\/issues\/issue-1$/);
});
