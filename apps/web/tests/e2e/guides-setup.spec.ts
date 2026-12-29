import { expect, type Page, test } from '@playwright/test';

import { mockGuides } from './guides.fixture';
import { mockWorkspace, repository } from './workspace.fixture';

const account = {
  baseUrl: null,
  displayName: 'Main',
  enabled: true,
  id: 'provider-1',
  lastSyncAt: null,
  providerType: 'GITHUB',
};

interface Progress {
  providerAccount: boolean;
  repository: boolean;
  webhookConfigured: boolean;
  webhookReceived: boolean;
}

/** Simulate an installation whose progress follows from the requests, like in the API. */
async function mockSetup(page: Page, start: Partial<Progress> = {}, role?: 'MANAGER') {
  const progress = {
    providerAccount: false,
    repository: false,
    webhookConfigured: false,
    webhookReceived: false,
    ...start,
  };
  const writes: string[] = [];
  const list = (items: object[]) => ({
    items,
    meta: { hasNextPage: false, hasPrevPage: false, itemCount: items.length, page: 1, pageCount: 1, perPage: 20 },
  });
  const configuration = () => ({
    callbackUrl: `https://ezrepo.example.com/api/webhooks/github/${repository.id}`,
    configured: progress.webhookConfigured,
    lastDeliveryAt: null,
    providerType: 'GITHUB',
    repositoryId: repository.id,
  });
  await mockWorkspace(page, { role });
  await page.route('**/api/v1/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.split('/api/v1/')[1]!;
    const call = `${request.method()} ${path}`;
    if (request.method() !== 'GET') writes.push(call);
    if (call === 'GET setup-progress')
      return route.fulfill({
        json: { ...progress, targetRepositoryId: progress.repository ? repository.id : null },
      });
    if (call === 'POST provider-accounts') progress.providerAccount = true;
    if (path === 'provider-accounts')
      return route.fulfill({ json: request.method() === 'GET' ? list([account]) : account });
    if (call === 'GET provider-accounts/provider-1/repositories')
      return route.fulfill({
        json: [{ name: 'ezrepo', owner: 'acme', providerRepositoryId: '42', tracked: false, url: repository.url }],
      });
    if (request.method() === 'POST' && path.startsWith('provider-accounts/provider-1/repositories')) {
      progress.repository = true;
      return route.fulfill({ json: repository });
    }
    if (call === 'GET repositories/webhook-configurations') return route.fulfill({ json: [configuration()] });
    if (call === `PUT repositories/${repository.id}/webhook-configuration`) {
      progress.webhookConfigured = true;
      return route.fulfill({ json: configuration() });
    }
    return route.fallback();
  });
  const guides = await mockGuides(page);
  return { guides, progress, writes };
}

/** Find the bubble of a step by its title. */
const step = (page: Page, name: string) => page.getByRole('dialog', { exact: true, name });

test('leads from an empty installation to the first delivery', async ({ page }, testInfo) => {
  const { guides, progress, writes } = await mockSetup(page);
  await page.goto('/');
  await step(page, 'Welcome to ezRepo').getByRole('button', { name: 'Start' }).click();

  await expect(page).toHaveURL('/admin/providers');
  await expect(step(page, 'Add a provider account')).toBeVisible();
  await page.locator('[data-guide="provider-add"]').click();
  await expect(step(page, 'Enter the access')).toContainText('continues by itself');
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('setup-3.png') });

  // Closing the dialog without a result leads back to the button.
  const providerDialog = page.locator('[data-guide="provider-dialog"]');
  await providerDialog.getByRole('button', { name: 'Close' }).click();
  await expect(step(page, 'Add a provider account')).toBeVisible();
  await page.locator('[data-guide="provider-add"]').click();
  await expect(step(page, 'Enter the access')).toBeVisible();
  await providerDialog.getByLabel('Name').fill('Main');
  await providerDialog.getByLabel('Personal access token').fill('invented-token');
  expect(writes).toEqual([]);
  await providerDialog.locator('button[type="submit"]').click();

  await expect(page).toHaveURL('/repositories');
  await expect(step(page, 'Add a repository')).toBeVisible();
  await page.locator('[data-guide="repository-add"]').click();
  await expect(step(page, 'Choose a repository')).toBeVisible();
  const repositoryDialog = page.locator('[data-guide="repository-dialog"]');
  await repositoryDialog.getByText('Select a provider account').click();
  await page.getByRole('option', { name: /Main/u }).click();
  await repositoryDialog.getByRole('button', { name: 'Next' }).click();
  await repositoryDialog.getByRole('checkbox').last().click();
  expect(writes).toEqual(['POST provider-accounts']);
  await repositoryDialog.getByRole('button', { name: /^Add/u }).click();

  await expect(page).toHaveURL(`/repositories/${repository.id}/webhook`);
  await expect(step(page, 'Save a webhook secret')).toBeVisible();
  const card = page.locator('[data-guide="repository-webhook"]');
  await card.getByRole('button', { name: 'Generate' }).click();
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('setup-6.png') });
  await card.locator('button[type="submit"]').click();

  await expect(step(page, 'Create the webhook at the provider')).toBeVisible();
  await expect(card.getByRole('link', { name: 'Open webhooks at the provider' })).toHaveAttribute(
    'href',
    `${repository.url}/settings/hooks`,
  );
  await page.locator('[data-guide-bubble]').getByRole('button', { name: 'Webhook is created' }).click();
  await expect(step(page, 'First delivery')).toContainText('Waiting for the first delivery');
  progress.webhookReceived = true;

  await expect(step(page, 'All set')).toBeVisible({ timeout: 10_000 });
  await expect(page).toHaveURL('/');
  expect(guides.states).toEqual([]);
  await step(page, 'All set').getByRole('button', { name: 'Set up notifications' }).click();
  await expect(page).toHaveURL('/notifications');
  await expect.poll(() => guides.states[0]).toEqual({ key: 'setup', status: 'COMPLETED', version: 1 });
  // Only the actions of the user write, and none of them reaches a provider.
  expect(writes.filter((call) => !call.includes('auth/me/guides'))).toEqual([
    'POST provider-accounts',
    'POST provider-accounts/provider-1/repositories',
    `PUT repositories/${repository.id}/webhook-configuration`,
  ]);
});

const steps: { path: string; progress: Partial<Progress>; title: string }[] = [
  { path: '/', progress: {}, title: 'Welcome to ezRepo' },
  { path: '/repositories', progress: { providerAccount: true }, title: 'Add a repository' },
  {
    path: `/repositories/${repository.id}/webhook`,
    progress: { providerAccount: true, repository: true },
    title: 'Save a webhook secret',
  },
  {
    path: `/repositories/${repository.id}/webhook`,
    progress: { providerAccount: true, repository: true, webhookConfigured: true },
    title: 'Create the webhook at the provider',
  },
  {
    path: '/',
    progress: { providerAccount: true, repository: true, webhookConfigured: true, webhookReceived: true },
    title: 'All set',
  },
];

for (const { path, progress, title } of steps) {
  test(`can be skipped and continued at "${title}"`, async ({ page }) => {
    const { guides } = await mockSetup(page, progress);
    guides.states = [{ key: 'setup', status: 'SKIPPED', version: 1 }];
    guides.autoStart = false;
    await page.goto('/admin/settings/system');
    const card = page.locator('[data-setup-card]');
    const start = card.getByRole('button', { name: /the setup$/u });
    await start.click();
    await expect(step(page, title)).toBeVisible();
    if (title !== 'Welcome to ezRepo') await expect(page).toHaveURL(path);
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-guide-bubble]')).toHaveCount(0);

    await page.locator('[data-guide="user-menu"]').click();
    await page.getByRole('menuitem', { name: 'Help' }).click();
    const entry = page.locator('[data-guide-entry="setup"]');
    await expect(entry).toContainText(`${Object.keys(progress).length} of 4 steps done`);
    await entry.click();
    await expect(step(page, title)).toBeVisible();
  });
}

test('finishes without a webhook', async ({ page }) => {
  const { guides } = await mockSetup(page, { providerAccount: true, repository: true });
  await page.goto('/admin/settings/system');
  await page.locator('[data-setup-card]').getByRole('button').click();
  await step(page, 'Save a webhook secret').getByRole('button', { name: 'Continue without webhook' }).click();
  await expect(page).toHaveURL('/');
  await step(page, 'All set').getByRole('button', { name: 'Finish' }).click();
  await expect.poll(() => guides.states.at(-1)?.status).toBe('COMPLETED');
});

test('explains typical problems after one minute', async ({ page }) => {
  await page.clock.install();
  await mockSetup(page, { providerAccount: true, repository: true, webhookConfigured: true });
  await page.goto('/admin/settings/system');
  await page.locator('[data-setup-card]').getByRole('button').click();
  await page.locator('[data-guide-bubble]').getByRole('button', { name: 'Webhook is created' }).click();
  const delivery = step(page, 'First delivery');
  await expect(delivery).toBeVisible();
  await expect(page.locator('[data-guide-problems]')).toHaveCount(0);
  await page.clock.fastForward(61_000);
  await expect(page.locator('[data-guide-problems]')).toContainText('No delivery yet?');
  await delivery.getByRole('button', { name: 'Continue without waiting' }).click();
  await expect(step(page, 'All set')).toBeVisible();
});

test('pauses when the user opens another page', async ({ page }) => {
  const { guides } = await mockSetup(page);
  await page.goto('/');
  await step(page, 'Welcome to ezRepo').getByRole('button', { name: 'Start' }).click();
  await expect(step(page, 'Add a provider account')).toBeVisible();
  await page.goBack();
  await expect(step(page, 'Add a provider account')).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(guides.states).toEqual([]);
});

test('is only for administrators', async ({ page }) => {
  await mockSetup(page, {}, 'MANAGER');
  await page.goto('/');
  await expect(step(page, 'Navigation')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('[data-guide="user-menu"]').click();
  await page.getByRole('menuitem', { name: 'Help' }).click();
  await expect(page.locator('[data-guide-entry="dashboard"]')).toBeVisible();
  await expect(page.locator('[data-guide-entry="setup"]')).toHaveCount(0);
  await page.goto('/admin/settings/system');
  await expect(page).toHaveURL('/');
});
