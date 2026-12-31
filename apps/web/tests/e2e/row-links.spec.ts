import { expect, test, type Page } from '@playwright/test';

import { group, groupBy, mockTable, type TableRow } from './tables.fixture';
import { mockWorkspace } from './workspace.fixture';

const timestamp = '2026-09-12T08:00:00.000Z';
const row: TableRow = {
  author: null,
  authorId: null,
  enabled: true,
  id: 'item-1',
  kind: 'DEPENDENCY',
  labels: [],
  lastSyncAt: timestamp,
  members: [],
  name: 'shop',
  number: '1',
  owner: 'acme',
  path: null,
  providerType: 'GITHUB',
  providerUpdatedAt: timestamp,
  providerUrl: 'https://github.test/acme/shop/1',
  repositoryId: 'repository-1',
  repositoryName: 'shop',
  repositoryOwner: 'acme',
  severity: 'HIGH',
  state: 'OPEN',
  title: 'Entry 1',
  url: 'https://github.test/acme/shop/1',
  workflowApprovalRequired: false,
  workflowStatus: 'SUCCESS',
};

/** Open the issues with one entry and return the cell that shows its repository. */
async function openIssues(page: Page) {
  await mockWorkspace(page);
  await mockTable(page, 'issues', { labels: { repositoryId: { 'repository-1': 'acme/shop' } }, rows: [row] });
  await page.goto('/issues');
  const cell = page.getByRole('cell', { name: 'acme/shop' });
  await expect(cell).toBeVisible();
  return cell;
}

for (const { cell, endpoint, path, target } of [
  { cell: 'acme/shop', endpoint: 'issues', path: '/issues', target: '/issues/item-1' },
  { cell: 'acme/shop', endpoint: 'pull-requests', path: '/pull-requests', target: '/pull-requests/item-1' },
  { cell: 'acme/shop', endpoint: 'security-alerts', path: '/alerts/dependencies', target: '/alerts/item-1' },
  { cell: 'acme', endpoint: 'repositories', path: '/repositories', target: '/repositories/item-1' },
])
  test(`opens an item of ${path} by a click on its row`, async ({ page }) => {
    await mockWorkspace(page);
    await mockTable(page, endpoint, { rows: [row] });
    await page.goto(path);
    await page.getByRole('cell', { exact: true, name: cell }).click();
    await expect(page).toHaveURL(target);
  });

test('opens a new tab with a modifier or the middle button', async ({ context, page }) => {
  const cell = await openIssues(page);
  for (const options of [{ modifiers: ['ControlOrMeta' as const] }, { button: 'middle' as const }]) {
    const opened = context.waitForEvent('page');
    await cell.click(options);
    const tab = await opened;
    await expect(tab).toHaveURL(/\/issues\/item-1$/);
    await tab.close();
  }
  await expect(page).toHaveURL('/issues');
});

test('keeps links, buttons, and selected text of a row', async ({ context, page }) => {
  await context.route('https://github.test/**', (route) => route.fulfill({ body: 'Provider' }));
  const cell = await openIssues(page);
  const opened = context.waitForEvent('page');
  await page
    .getByRole('row', { name: /Entry 1/ })
    .getByRole('link', { name: 'Open in provider' })
    .click();
  await expect(await opened).toHaveURL('https://github.test/acme/shop/1');
  expect(context.pages()).toHaveLength(2);
  await expect(page).toHaveURL('/issues');

  const text = (await cell.getByText('acme/shop').or(cell).last().boundingBox())!;
  await page.mouse.move(text.x + 1, text.y + text.height / 2);
  await page.mouse.down();
  await page.mouse.move(text.x + text.width - 1, text.y + text.height / 2, { steps: 5 });
  await page.mouse.up();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('acme');
  // A started navigation would have requested the issue by now.
  await page.evaluate(() => new Promise((resolve) => setTimeout(resolve, 300)));
  await expect(page).toHaveURL('/issues');
  await page.getByRole('cell', { exact: true, name: '#1' }).click();
  await expect(page).toHaveURL('/issues/item-1');
});

test('opens items inside of groups, while a group row only toggles its group', async ({ page }) => {
  await openIssues(page);
  await groupBy(page, 'Repository');
  await group(page, 'acme/shop', 1).click();
  await expect(page.getByRole('link', { name: 'Entry 1' })).toBeVisible();
  await expect(page).toHaveURL('/issues');
  await page.getByRole('cell', { exact: true, name: '#1' }).click();
  await expect(page).toHaveURL('/issues/item-1');
});

test('does nothing for rows without a page in ezRepo', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'workflow-runs', {
    rows: [
      { ...row, completedAt: timestamp, displayTitle: 'Run 1', durationMs: 1, status: 'SUCCESS', workflowName: 'CI' },
    ],
  });
  await page.goto('/workflow-runs');
  const cell = page.getByRole('cell', { name: 'acme/shop' });
  await cell.click();
  await expect(page).toHaveURL('/workflow-runs');
  await expect(page.getByRole('row').filter({ has: cell })).toHaveCSS('cursor', 'auto');
});
