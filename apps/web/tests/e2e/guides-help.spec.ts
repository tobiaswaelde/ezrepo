import { expect, type Page, test } from '@playwright/test';

import { guides } from '../../app/guides/index';
import { getAccessibleGuides } from '../../app/util/guides';
import { mockGuides } from './guides.fixture';
import { expectNoHorizontalOverflow, mockWorkspace, repository } from './workspace.fixture';

/** Open the help window from the user menu. */
async function openHelp(page: Page) {
  await page.locator('[data-guide="user-menu"]').click();
  await page.getByRole('menuitem', { name: 'Help' }).click();
  const help = page.getByRole('dialog', { name: 'Help' });
  await expect(help).toBeVisible();
  return help;
}

/** Offer one repository, so that its guide has a page. */
async function mockRepositories(page: Page, items: object[]): Promise<void> {
  await page.route('**/api/v1/repositories?**', (route) =>
    route.fulfill({
      json: { items, meta: { itemCount: items.length, page: 1, pageCount: items.length, perPage: 20 } },
    }),
  );
}

test('plays a skipped guide on its page', async ({ page }) => {
  await mockWorkspace(page);
  const guides = await mockGuides(page, {
    autoStart: false,
    states: [
      { key: 'dashboard', status: 'COMPLETED', version: 1 },
      { key: 'repositories', status: 'SKIPPED', version: 1 },
    ],
  });
  await page.goto('/');
  const help = await openHelp(page);
  await expect(help.locator('[data-guide-entry="dashboard"]')).toContainText('Finished');
  await expect(help.locator('[data-guide-entry="settings"]')).toContainText('New');
  const entry = help.locator('[data-guide-entry="repositories"]');
  await expect(entry).toContainText('Skipped');

  await entry.click();
  await expect(page).toHaveURL('/repositories');
  await expect(help).toHaveCount(0);
  await expect(page.getByRole('dialog', { name: 'Your repositories' })).toBeVisible();
  await page.locator('[data-guide-bubble]').getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('dialog', { name: 'Add a repository' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(0);
  await expect.poll(() => guides.states.at(-1)).toEqual({ key: 'repositories', status: 'SKIPPED', version: 1 });
});

test('opens the first entry for a guide that needs one', async ({ page }) => {
  await mockWorkspace(page);
  await mockGuides(page, { autoStart: false });
  await mockRepositories(page, [repository]);
  await page.goto('/');
  const help = await openHelp(page);
  await help.locator('[data-guide-entry="repository-details"]').click();
  await expect(page).toHaveURL(`/repositories/${repository.id}`);
  await expect(page.getByRole('dialog', { name: 'Freshness of the data' })).toBeVisible();
});

test('explains why a guide is unavailable', async ({ page }) => {
  await mockWorkspace(page);
  await mockGuides(page, { autoStart: false });
  await mockRepositories(page, []);
  await page.goto('/');
  const entry = (await openHelp(page)).locator('[data-guide-entry="repository-details"]');
  await expect(entry).toBeDisabled();
  await expect(entry).toContainText('Available as soon as you can access a repository.');
});

test('changes the automatic start and shows all guides again', async ({ page }) => {
  await mockWorkspace(page);
  const guides = await mockGuides(page, {
    autoStart: false,
    states: [{ key: 'repositories', status: 'SKIPPED', version: 1 }],
  });
  await page.goto('/');
  const help = await openHelp(page);
  const autoStart = help.getByRole('switch', { name: 'Show guides automatically' });
  await expect(autoStart).not.toBeChecked();
  await autoStart.click();
  await expect(autoStart).toBeChecked();
  expect(guides.autoStart).toBe(true);

  await help.getByRole('button', { name: 'Show all guides again' }).click();
  await expect(help.locator('[data-guide-entry="repositories"]')).toContainText('New');
  expect(guides.states).toEqual([]);
  await help.getByRole('button', { exact: true, name: 'Close' }).click();
  await expect(page.locator('[data-guide="user-menu"]')).toBeFocused();
  await page.locator('[data-guide="navigation"]').getByRole('link', { name: 'Repositories' }).click();
  await expect(page.getByRole('dialog', { name: 'Your repositories' })).toBeVisible();
});

test('opens from the search and the settings, also without saved results', async ({ page }) => {
  await mockWorkspace(page);
  await mockGuides(page, { fails: true });
  await page.goto('/admin/settings');
  await page.locator('main').getByRole('button', { name: 'Help' }).click();
  const help = page.getByRole('dialog', { name: 'Help' });
  await expect(help.locator('[data-guide-entry="dashboard"]')).toBeEnabled();
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);

  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByRole('option', { name: /^Help/ }).click();
  await help.locator('[data-guide-entry="dashboard"]').click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
});

for (const role of ['VIEWER', 'MANAGER', 'SYSTEM_ADMIN'] as const) {
  test(`lists guides for the pages of a ${role} on a phone`, async ({ page }, testInfo) => {
    await page.setViewportSize({ height: 740, width: 360 });
    await mockWorkspace(page, { role });
    await mockGuides(page, { autoStart: false });
    await page.goto('/');
    const help = await openHelp(page);
    const keys = await help
      .locator('[data-guide-entry]')
      .evaluateAll((entries) => entries.map((entry) => entry.getAttribute('data-guide-entry')));
    expect(keys).toEqual(getAccessibleGuides(guides, role).map(({ key }) => key));
    await expectNoHorizontalOverflow(page);
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath(`help-${role}.png`) });
  });
}
