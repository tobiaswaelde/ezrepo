import { expect, type Page, test } from '@playwright/test';

import { mockWorkspace } from './workspace.fixture';

interface SavedState {
  key: string;
  status: string;
  version: number;
}

/** Answer requests for guides from memory, like the API would for one user. */
async function mockGuides(page: Page, options: { autoStart?: boolean; fails?: boolean; states?: SavedState[] } = {}) {
  const guides = { autoStart: options.autoStart ?? true, states: options.states ?? [] };
  await page.route('**/api/v1/auth/me/guides', async (route) => {
    if (options.fails) return route.fulfill({ json: {}, status: 500 });
    if (route.request().method() === 'PATCH') Object.assign(guides, route.request().postDataJSON());
    return route.fulfill({ json: guides });
  });
  await page.route('**/api/v1/auth/me/guides/*', async (route) => {
    const key = route.request().url().split('/').at(-1)!;
    const state = { key, ...(route.request().postDataJSON() as Omit<SavedState, 'key'>) };
    guides.states = [...guides.states.filter((entry) => entry.key !== key), state];
    return route.fulfill({ json: { ...state, updatedAt: '2026-01-01T00:00:00.000Z' } });
  });
  return guides;
}

/** Wait longer than an automatic guide needs to start. */
async function expectNoGuide(page: Page): Promise<void> {
  await expect(page.locator('[data-page-content]')).toBeVisible();
  await page.waitForTimeout(2_000);
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(0);
}

test.beforeEach(async ({ page }) => mockWorkspace(page));

test('plays a guide on the first visit of a page only', async ({ page }) => {
  const guides = await mockGuides(page);
  await page.goto('/repositories');
  const bubble = page.locator('[data-guide-bubble]');
  await expect(bubble).toHaveCount(1);
  await expect(page.getByRole('dialog', { name: 'Your repositories' })).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(bubble).toHaveCount(0);
  await expect.poll(() => guides.states).toEqual([{ key: 'repositories', status: 'SKIPPED', version: 1 }]);

  await page.reload();
  await expectNoGuide(page);
});

test('does not repeat a finished guide', async ({ page }) => {
  const guides = await mockGuides(page, { states: [{ key: 'dashboard', status: 'COMPLETED', version: 1 }] });
  await page.goto('/repositories');
  const bubble = page.locator('[data-guide-bubble]');
  await expect(bubble).toBeVisible();
  while ((await bubble.getByRole('button', { name: 'Next' }).count()) > 0)
    await bubble.getByRole('button', { name: 'Next' }).click();
  await bubble.getByRole('button', { name: 'Finish' }).click();
  await expect.poll(() => guides.states.at(-1)?.status).toBe('COMPLETED');

  await page.getByRole('link', { exact: true, name: 'Dashboard' }).first().click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expectNoGuide(page);
});

test('skips the guide when the user leaves the page and plays one guide at a time', async ({ page }) => {
  const guides = await mockGuides(page);
  await page.goto('/repositories');
  await expect(page.getByRole('dialog', { name: 'Your repositories' })).toBeVisible();
  await page.evaluate(() => {
    const root = document.querySelector('#__nuxt') as unknown as {
      __vue_app__: { $nuxt: { $router: { push: (path: string) => void } } };
    };
    root.__vue_app__.$nuxt.$router.push('/');
  });
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(1);
  expect(guides.states).toEqual([{ key: 'repositories', status: 'SKIPPED', version: 1 }]);
});

test('does not interrupt an open dialog', async ({ page }) => {
  const guides = await mockGuides(page);
  await page.goto('/repositories?dialog=add');
  await expect(page.locator('[data-guide="repository-dialog"]')).toBeVisible();
  await expectNoGuide(page);
  expect(guides.states).toEqual([]);
});

test('does not interrupt a form with unsaved changes', async ({ page }) => {
  await mockGuides(page);
  let answer = () => {};
  // The results arrive after the form has changes, so the guide is still waiting.
  await page.route('**/api/v1/auth/me/guides', async (route) => {
    await new Promise<void>((resolve) => (answer = resolve));
    await route.fallback();
  });
  await page.goto('/admin/settings');
  await page.locator('input[autocomplete="given-name"]').fill('Changed');
  answer();
  await expectNoGuide(page);
});

test('starts no guide after a failed request or with the automatic start turned off', async ({ page }) => {
  await mockGuides(page, { fails: true });
  await page.goto('/repositories');
  await expectNoGuide(page);
  // Guides are an extra, so their failure does not disturb the page.
  await expect(page.locator('[data-page-content] [role="alert"]')).toHaveCount(0);

  await page.unrouteAll();
  await mockWorkspace(page);
  await mockGuides(page, { autoStart: false });
  await page.reload();
  await expectNoGuide(page);
});

test('offers to turn off automatic guides in the first one', async ({ page }) => {
  const guides = await mockGuides(page);
  await page.goto('/repositories');
  await page.locator('[data-guide-bubble]').getByRole('button', { name: 'guides automatically' }).click();
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(0);
  expect(guides.autoStart).toBe(false);
  await page.goto('/');
  await expectNoGuide(page);
});
