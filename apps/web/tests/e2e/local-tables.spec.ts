import { expect, test, type Locator, type Page } from '@playwright/test';

import { group } from './tables.fixture';
import { mockWorkspace } from './workspace.fixture';

const members = ['zoe', 'adam', 'mia'].map((username, index) => ({
  id: `membership-${index}`,
  role: index ? 'VIEWER' : 'MANAGER',
  user: { avatarUpdatedAt: null, firstName: null, id: `user-${index}`, lastName: null, username },
  userId: `user-${index}`,
}));
const providerRepositories = Array.from({ length: 40 }, (_, index) => ({
  name: `project-${index}`,
  owner: index < 30 ? 'acme' : 'tools',
  providerRepositoryId: `provider-repository-${index}`,
  tracked: index === 0,
  url: `https://github.test/project-${index}`,
}));

/** Choose one entry in the grouping or sorting menu of one table. */
async function chooseField(page: Page, scope: Locator, menu: 'Group by' | 'Sort', field: string): Promise<void> {
  await scope.getByRole('button', { name: menu, exact: true }).click();
  const popover = page.getByRole('dialog', { name: menu });
  await popover.getByRole('combobox', { name: 'Select field' }).click();
  await page.getByRole('option', { name: field, exact: true }).click();
  await popover.getByRole('button').last().click();
  // The first key press can close the tooltip of the last button.
  await expect(async () => {
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0, { timeout: 500 });
  }).toPass();
}

/** Find the card with a heading. */
function card(page: Page, heading: string): Locator {
  return page
    .locator('[data-slot="root"]')
    .filter({ has: page.getByRole('heading', { exact: true, name: heading }) })
    .last();
}

test('groups members by role and moves a changed member to its new group', async ({ page }) => {
  await mockWorkspace(page);
  await page.route('**/api/v1/repositories/repository-1/memberships', (route) => route.fulfill({ json: members }));
  await page.route('**/api/v1/repositories/repository-1/memberships/user-2', (route) =>
    route.fulfill({ json: { ...members[2], role: 'MANAGER' } }),
  );
  await page.goto('/repositories/repository-1/members');
  const scope = card(page, 'Members');
  await expect(scope.getByText(/^(?:adam|mia|zoe)$/)).toHaveCount(3);
  await expect(scope.getByText(/^Showing/)).toHaveCount(0);
  await expect(scope.getByRole('combobox', { name: 'Loading mode' })).toHaveCount(0);

  await chooseField(page, scope, 'Sort', 'User');
  await expect(scope.getByText(/^(?:adam|mia|zoe)$/)).toHaveText(['adam', 'mia', 'zoe']);

  await chooseField(page, scope, 'Group by', 'Repository role');
  await group(page, 'Viewer', 2).click();
  await expect(scope.getByText('zoe')).toHaveCount(0);
  await scope.getByRole('row').filter({ hasText: 'mia' }).getByRole('combobox').click();
  await page.getByRole('option', { name: 'Repository manager' }).click();
  await expect(group(page, 'Viewer', 1)).toHaveAttribute('aria-expanded', 'true');
  await group(page, 'Repository manager', 2).click();
  await expect(scope.getByText('mia')).toBeVisible();
});

test('groups workflow filters by mode and counts a new filter', async ({ page }) => {
  await mockWorkspace(page);
  await page.route('**/api/v1/repositories/repository-1/workflow-filters', (route) =>
    route.request().method() === 'POST'
      ? route.fulfill({ json: { id: 'filter-3', mode: 'ALLOW', pattern: 'release-*' } })
      : route.fulfill({
          json: [
            { id: 'filter-1', mode: 'ALLOW', pattern: 'ci-*' },
            { id: 'filter-2', mode: 'DENY', pattern: 'draft-*' },
          ],
        }),
  );
  await page.goto('/repositories/repository-1/settings');
  const scope = card(page, 'Workflow filters');
  await chooseField(page, scope, 'Group by', 'Mode');
  await group(page, 'Allow', 1).click();
  await scope.getByRole('textbox').fill('release-*');
  await scope.getByRole('button', { name: 'Add workflow filter' }).click();
  await expect(group(page, 'Allow', 2)).toBeVisible();
  await expect(scope.getByText('release-*')).toBeVisible();
});

test('keeps the selection of repositories while the user groups and searches', async ({ page }) => {
  await mockWorkspace(page);
  await page.route(/\/api\/v1\/provider-accounts(?:\?.*)?$/, (route) =>
    route.fulfill({
      json: {
        items: [{ displayName: 'Production', enabled: true, id: 'provider-1', providerType: 'GITHUB' }],
        meta: { hasNextPage: false, hasPrevPage: false, itemCount: 1, page: 1, pageCount: 1, perPage: 100 },
      },
    }),
  );
  await page.route('**/api/v1/provider-accounts/provider-1/repositories', (route) =>
    route.fulfill({ json: providerRepositories }),
  );
  await page.goto('/repositories');
  await page.getByRole('button', { name: 'Add repository' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add repositories' });
  await dialog.getByRole('button', { name: 'Provider account' }).click();
  await page.getByRole('option', { name: /^Production/ }).click();
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect(dialog.getByRole('checkbox', { name: /^Select acme/ })).toHaveCount(30);
  await dialog.getByRole('checkbox', { name: 'Select acme/project-5' }).click();

  await chooseField(page, dialog, 'Group by', 'Owner');
  await group(page, 'acme', 30).click();
  await expect(dialog.getByRole('checkbox', { name: 'Select acme/project-5' })).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: /^Select acme/ })).toHaveCount(30);
  await group(page, 'tools', 10).click();
  await dialog.getByRole('checkbox', { name: 'Select tools/project-35' }).click();

  await dialog.getByPlaceholder('Search repositories').fill('project-3');
  await expect(group(page, 'tools', 10)).toHaveAttribute('aria-expanded', 'true');
  await expect(group(page, 'acme', 1)).toBeVisible();
  await expect(dialog.getByText('Selected: 2', { exact: true })).toBeVisible();
  await dialog.getByRole('checkbox', { name: 'Select all' }).first().click();
  await expect(dialog.getByText('Selected: 12', { exact: true })).toBeVisible();
  await dialog.screenshot({ path: test.info().outputPath('repository-selection-grouped.png') });
});
