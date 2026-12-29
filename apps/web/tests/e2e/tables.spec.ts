import { expect, test } from '@playwright/test';

import {
  expectUniqueRows,
  group,
  groupBy,
  mockTable,
  scrollToEnd,
  type TableRow,
  useInfiniteScroll,
} from './tables.fixture';
import { mockWorkspace } from './workspace.fixture';

/** Create tracked repositories of two owners, of which every fourth is disabled. */
function createRepositories(count: number): TableRow[] {
  return Array.from({ length: count }, (_, index) => ({
    enabled: index % 4 !== 3,
    id: `repository-${index}`,
    lastSyncAt: null,
    members: [],
    name: `project-${String(index).padStart(3, '0')}`,
    owner: index % 2 ? 'beta' : 'acme',
    providerAccountId: index % 2 ? 'provider-2' : 'provider-1',
    providerType: index % 2 ? 'GITLAB' : 'GITHUB',
    updatesEnabled: false,
    url: 'https://github.test/acme/project',
    workflowRunCount: 0,
    workflowRunRetentionDays: null,
  }));
}

const labels = { providerAccountId: { 'provider-1': 'Company GitHub', 'provider-2': 'Private GitLab' } };

test('shows two levels of groups with readable names and keeps them', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { labels, rows: createRepositories(40) });
  await page.goto('/repositories');
  await groupBy(page, 'Provider account', 'Status');

  await expect(group(page, 'Private GitLab', 20)).toHaveAttribute('aria-expanded', 'false');
  await group(page, 'Private GitLab', 20).click();
  await expect(group(page, 'Enabled', 10)).toBeVisible();
  await group(page, 'Disabled', 10).click();
  await expect(page.getByRole('link', { name: 'project-003' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'project-001' })).toHaveCount(0);

  await page.reload();
  await expect(group(page, 'Private GitLab', 20)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'project-003' })).toBeVisible();

  await page
    .getByRole('button', { name: 'Collapse all groups' })
    .or(page.getByRole('button', { name: 'Expand all groups' }))
    .click();
  await expect(group(page, 'Company GitHub', 20)).toHaveAttribute('aria-expanded', 'true');
});

test('translates the names of groups', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('table:repositories:grouping', JSON.stringify(['providerType', 'enabled']));
    localStorage.setItem('table:repositories:expanded-groups', '[]');
  });
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { rows: createRepositories(8) });
  await page.goto('/repositories');
  await page.getByRole('button', { name: /^GitLab, 4/ }).click();

  await expect(page.getByRole('button', { name: 'Disabled, 2 entries' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enabled, 2 entries' })).toBeVisible();
});

test('loads all rows while scrolling and keeps the loading mode', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { rows: createRepositories(65) });
  await page.goto('/repositories');
  await useInfiniteScroll(page);
  const links = page.getByRole('link', { name: /^project-/ });
  await expect(links.first()).toBeVisible();
  await expect
    .poll(async () => {
      await scrollToEnd(page);
      return links.count();
    })
    .toBe(65);
  await expectUniqueRows(links, 65);
  await expect(page.getByText('65 of 65 loaded')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0);

  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Loading mode' })).toContainText('Infinite scroll');
  await expect(page.getByText('of 65 loaded')).toBeVisible();
});

test('loads the rows of a group while scrolling', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { rows: createRepositories(120) });
  await page.goto('/repositories');
  await useInfiniteScroll(page);
  await groupBy(page, 'Owner');
  await group(page, 'beta', 60).click();
  const links = page.getByRole('link', { name: /^project-/ });
  await expect
    .poll(async () => {
      await scrollToEnd(page);
      return links.count();
    })
    .toBe(60);
  await expectUniqueRows(links, 60);
  await expect(page.getByText('60 of 60 loaded')).toBeVisible();
});

test('keeps rows after a failed batch and loads more with the keyboard', async ({ page }) => {
  await mockWorkspace(page);
  const table = await mockTable(page, 'repositories', { rows: createRepositories(45) });
  table.fail = (url) => url.searchParams.get('page') === '3';
  await page.goto('/repositories');
  await useInfiniteScroll(page);
  const links = page.getByRole('link', { name: /^project-/ });
  await expect
    .poll(async () => {
      await scrollToEnd(page);
      return page.getByText('More entries could not be loaded.').isVisible();
    })
    .toBe(true);
  await expect(links).toHaveCount(20);
  await expect(page.getByRole('alert')).toHaveCount(1);

  table.fail = undefined;
  await page.getByRole('button', { name: 'Retry' }).focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => links.count()).toBeGreaterThan(20);
  await expect(page.getByText('More entries could not be loaded.')).toHaveCount(0);
});

test('shows a failed list only in the message of the page', async ({ page }) => {
  await mockWorkspace(page);
  const table = await mockTable(page, 'repositories', { rows: createRepositories(5) });
  table.fail = () => true;
  await page.goto('/repositories');

  await expect(page.getByRole('alert')).toHaveCount(1);
  await expect(page.getByText('No repositories are tracked.')).toHaveCount(0);
  table.fail = undefined;
  await page.getByRole('alert').getByRole('button').first().click();
  await expect(page.getByRole('link', { name: 'project-000' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('moves a changed row to its new group', async ({ page }) => {
  await mockWorkspace(page);
  const table = await mockTable(page, 'repositories', { rows: createRepositories(8) });
  await page.route('**/api/v1/repositories/repository-0', (route) => {
    table.rows[0]!.enabled = false;
    return route.fulfill({ json: {} });
  });
  await page.goto('/repositories');
  await groupBy(page, 'Status');
  await group(page, 'Enabled', 6).click();
  await page.getByRole('row').filter({ hasText: 'project-000' }).getByRole('button', { name: 'Disable' }).click();

  await expect(group(page, 'Disabled', 3)).toBeVisible();
  await expect(group(page, 'Enabled', 5)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByRole('link', { name: 'project-000' })).toHaveCount(0);
});

test('applies filters to groups and removes a grouping', async ({ page }) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'table:repositories:filtering',
      JSON.stringify({
        filters: [{ field: 'enabled', id: 'filter-1', operator: 'equals', value: true }],
        operator: 'AND',
      }),
    ),
  );
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { rows: createRepositories(16) });
  await page.goto('/repositories');
  await groupBy(page, 'Owner');
  await expect(group(page, 'acme', 8)).toBeVisible();
  await expect(group(page, 'beta', 4)).toBeVisible();

  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  await page.getByRole('button', { name: 'Clear grouping' }).click();
  await expect(page.getByRole('link', { name: 'project-000' })).toBeVisible();
});

test('opens the page of the address and keeps it after changes', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { rows: createRepositories(45) });
  await page.goto('/repositories?page=3');
  await expect(page.getByRole('link', { name: 'project-020' })).toBeVisible();
  await expect(page).toHaveURL(/page=3/);
  await page.getByRole('button', { name: 'Next Page' }).click();
  await expect(page.getByRole('link', { name: 'project-030' })).toBeVisible();
  await expect(page).toHaveURL(/page=4/);
});

test('does not navigate again after loading, so that going back at once works', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'repositories', { rows: createRepositories(3) });
  await page.goto('/');
  const link = page.locator('nav').getByRole('link', { name: 'Repositories', exact: true }).first();
  await expect(link).toBeVisible();
  const navigations = await page.evaluateHandle(() => {
    const app = document.querySelector('#__nuxt') as unknown as {
      __vue_app__: { $nuxt: { $router: { afterEach(hook: (to: { fullPath: string }) => void): void } } };
    };
    const paths: string[] = [];
    app.__vue_app__.$nuxt.$router.afterEach(({ fullPath }) => void paths.push(fullPath));
    return paths;
  });

  await link.click();
  await expect(page.getByRole('link', { name: 'project-000' })).toBeVisible();
  await page.waitForTimeout(300);

  expect(await navigations.jsonValue()).toEqual(['/repositories']);
});
