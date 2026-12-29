import { expect, test, type Page } from '@playwright/test';

import { group, groupBy, mockTable, type TableRow } from './tables.fixture';
import { mockWorkspace } from './workspace.fixture';

const timestamp = '2026-09-12T08:00:00.000Z';
const repositoryLabels = { 'repository-1': 'acme/shop', 'repository-2': 'acme/tools' };

/** Create issues or pull requests of two repositories, some of them without an author. */
function createWorkItems(count: number): TableRow[] {
  return Array.from({ length: count }, (_, index) => ({
    author: index % 3 ? { avatarUrl: null, displayName: 'Taylor', url: null, username: 'taylor' } : null,
    authorId: index % 3 ? 'author-1' : null,
    draft: index % 2 === 0,
    id: `item-${index}`,
    labels: [],
    milestone: null,
    number: String(index),
    providerType: index % 2 ? 'GITLAB' : 'GITHUB',
    providerUpdatedAt: timestamp,
    repositoryId: index % 2 ? 'repository-2' : 'repository-1',
    repositoryName: index % 2 ? 'tools' : 'shop',
    repositoryOwner: 'acme',
    state: index % 4 ? 'OPEN' : 'CLOSED',
    title: `Entry ${String(index).padStart(3, '0')}`,
    url: 'https://github.test/acme/shop/issues/1',
    workflowApprovalRequired: false,
    workflowStatus: index % 4 ? 'SUCCESS' : 'FAILED',
  }));
}

/** Start with a loading mode and grouping that were chosen before. */
async function restoreTable(page: Page, name: string, mode: string, grouping: string[]): Promise<void> {
  await page.addInitScript(
    ([key, loadingMode, fields]) => {
      localStorage.setItem(`table:${key}:loading-mode`, loadingMode!);
      localStorage.setItem(`table:${key}:grouping`, fields!);
    },
    [name, mode, JSON.stringify(grouping)],
  );
}

test('groups issues by state, repository, author, and provider', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'issues', {
    labels: { authorId: { 'author-1': 'taylor' }, repositoryId: repositoryLabels },
    rows: createWorkItems(12),
  });
  await page.goto('/issues');
  await groupBy(page, 'Author');
  await expect(group(page, 'Without author', 4)).toBeVisible();
  await expect(group(page, 'taylor', 8)).toBeVisible();

  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  await page.getByRole('button', { name: 'Clear grouping' }).click();
  await page.keyboard.press('Escape');
  await groupBy(page, 'State', 'Provider');
  await group(page, 'Closed', 3).click();
  await expect(group(page, 'GitHub', 3)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Work overview' }).getByText('Open issues', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  await page.getByRole('button', { name: 'Clear grouping' }).click();
  await page.keyboard.press('Escape');
  await groupBy(page, 'Repository');
  await group(page, 'acme/tools', 6).click();
  await expect(page.getByRole('link', { name: 'Entry 001' })).toHaveAttribute('href', '/issues/item-1');
  await expect(page.getByRole('link', { name: 'Entry 000' })).toHaveCount(0);
});

test('groups pull requests by repository and workflow status within the filters of the address', async ({ page }) => {
  await restoreTable(page, 'pull-requests', 'infinite', ['repositoryId', 'workflowStatus']);
  await mockWorkspace(page);
  const table = await mockTable(page, 'pull-requests', {
    labels: { repositoryId: repositoryLabels },
    rows: createWorkItems(12),
  });
  await page.goto('/pull-requests?preset=open');
  await expect(group(page, 'acme/shop', 3)).toBeVisible();
  await group(page, 'acme/tools', 6).click();
  await group(page, 'Successful', 6).click();
  await expect(page.getByRole('link', { name: /^Entry/ })).toHaveCount(6);
  expect(table.requests.every((url) => url.searchParams.get('where')?.includes('OPEN'))).toBe(true);
});
