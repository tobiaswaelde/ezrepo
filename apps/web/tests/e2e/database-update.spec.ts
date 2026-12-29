import { expect, test, type Page } from '@playwright/test';

import { docsUrl } from '../../app/util/docs-links';
import { expectNoHorizontalOverflow, mockWorkspace, outdatedResponse } from './workspace.fixture';

const documentationUrl = docsUrl('databaseUpdate');

/** Mock an API that refuses data until the returned function reports the applied update. */
async function mockOutdatedDatabase(page: Page, options: { role?: string; signedIn?: boolean } = {}) {
  let outdated = true;
  await mockWorkspace(page, {
    ...options,
    fail: () => outdated,
    failSettings: true,
    failure: outdatedResponse,
    schema: () => (outdated ? 'outdated' : 'ok'),
  });
  return () => {
    outdated = false;
  };
}

function banner(page: Page) {
  return page.locator('[data-database-update-banner]');
}

for (const path of [
  '/',
  '/inbox',
  '/issues',
  '/updates',
  '/workflow-runs',
  '/workflows/awaiting-approval',
  '/alerts/dependencies',
  '/repositories',
  '/repositories/repository-1',
  '/jobs',
  '/notifications',
  '/admin/users',
  '/admin/settings/system',
  '/admin/settings/runners',
]) {
  test(`shows only the banner on ${path}`, async ({ page }) => {
    await mockOutdatedDatabase(page);
    await page.goto(path);

    await expect(banner(page)).toHaveCount(1);
    await expect(banner(page)).toContainText('Database update missing');
    await expect(page.getByRole('contentinfo')).toContainText('Database update missing');
    await expect(page.getByRole('contentinfo')).not.toContainText('Live');
    await expect(page.locator('#main-content')).not.toContainText('Loading');
    await expect(page.locator('[data-page-error]')).toHaveCount(0);
    for (const width of [1169, 390]) {
      await page.setViewportSize({ height: 800, width });
      await expectNoHorizontalOverflow(page);
    }
  });
}

test('links to the instructions for administrators', async ({ page }) => {
  await mockOutdatedDatabase(page);
  await page.goto('/issues');

  await expect(banner(page).getByRole('link', { name: 'How to fix this' })).toHaveAttribute('href', documentationUrl);
});

test('asks other users to contact an administrator', async ({ page }) => {
  await mockOutdatedDatabase(page, { role: 'VIEWER' });
  await page.goto('/issues');

  await expect(banner(page)).toContainText('Please contact an administrator.');
  await expect(banner(page).getByRole('link')).toHaveCount(0);
});

test('shows the banner without the link on the sign-in page', async ({ page }) => {
  await mockOutdatedDatabase(page, { signedIn: false });
  await page.goto('/auth/signin');

  await expect(banner(page)).toHaveCount(1);
  await expect(banner(page).getByRole('link')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
});

for (const { message, name, outdated, status } of [
  { message: null, name: 'only the banner while a database update is missing', outdated: true, status: 500 },
  {
    message: 'Signing in is not possible at the moment. Try again shortly.',
    name: 'that signing in is not possible',
    outdated: false,
    status: 500,
  },
  { message: 'Your username or password is incorrect.', name: 'wrong credentials', outdated: false, status: 401 },
]) {
  test(`shows ${name} after signing in failed`, async ({ page }) => {
    if (outdated) await mockOutdatedDatabase(page, { signedIn: false });
    else await mockWorkspace(page, { signedIn: false });
    await page.route('**/api/v1/auth/signin', (route) => route.fulfill({ json: {}, status }));
    await page.goto('/auth/signin');
    await expect(banner(page)).toHaveCount(outdated ? 1 : 0);
    await page.getByLabel('Username').fill('taylor');
    await page.getByLabel('Password').fill('example-password-1');

    const response = page.waitForResponse('**/api/v1/auth/signin');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await response;

    const form = page.locator('form');
    if (message) await expect(form.locator('[data-slot="description"]')).toHaveText(message);
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
    await expect(form.locator('[data-slot="description"]')).toHaveCount(message ? 1 : 0);
  });
}

test('shows the normal page after the update', async ({ page }) => {
  const applyUpdate = await mockOutdatedDatabase(page);
  await page.goto('/issues');
  await banner(page).getByRole('button', { name: 'Check again' }).click();
  await expect(banner(page)).toHaveCount(1);

  applyUpdate();
  await banner(page).getByRole('button', { name: 'Check again' }).click();

  await expect(banner(page)).toHaveCount(0);
  await expect(page.getByText('No matching work items.')).toBeVisible();
  await expect(page.locator('[data-page-error]')).toHaveCount(0);
});

test('keeps the session when the user cannot be loaded for a moment', async ({ page }) => {
  await mockWorkspace(page);
  let fail = true;
  await page.route('**/api/v1/auth/me', (route) =>
    fail ? route.fulfill({ json: {}, status: 500 }) : route.fallback(),
  );
  await page.goto('/issues');
  await expect(page).toHaveURL(/\/auth\/signin$/);

  fail = false;
  await page.goto('/issues');
  await expect(page.getByText('No matching work items.')).toBeVisible();
});
