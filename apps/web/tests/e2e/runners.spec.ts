import { expect, test, type Page } from '@playwright/test';

/** Mock the authenticated shell used by the settings pages. */
async function mockShell(page: Page, role: 'MANAGER' | 'SYSTEM_ADMIN'): Promise<void> {
  const emptyPage = {
    items: [],
    meta: { hasNextPage: false, hasPrevPage: false, itemCount: 0, page: 1, pageCount: 0, perPage: 25 },
  };
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: emptyPage }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { id: 'user', role, username: 'user' } }));
  await page.route('**/api/v1/settings', (route) =>
    route.fulfill({ json: { dateTimeFormat: 'LOCALE_MEDIUM', workflowRunRetentionDays: 90 } }),
  );
  await page.route('**/api/v1/dashboard/awaiting-approval', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/version/latest', (route) => route.fulfill({ json: { latest: null } }));
}

test('adds a runner, creates a token for it, and revokes it', async ({ page }, testInfo) => {
  await mockShell(page, 'SYSTEM_ADMIN');
  let runners: object[] = [];
  let created: unknown;
  await page.route('**/api/v1/notification-channels/manageable-repositories', (route) =>
    route.fulfill({ json: [{ id: 'repository-1', name: 'ezrepo', owner: 'tobiaswaelde' }] }),
  );
  await page.route(/\/api\/v1\/runners(?:\/runner-1)?$/, (route) => {
    const method = route.request().method();
    if (method === 'DELETE') {
      runners = runners.map((runner) => ({ ...runner, repositories: [], revokedAt: '2026-12-27T04:00:00.000Z' }));
      return route.fulfill({ status: 204 });
    }
    if (method === 'GET') return route.fulfill({ json: runners });
    created = route.request().postDataJSON();
    const runner = {
      createdAt: '2026-12-27T01:00:00.000Z',
      id: 'runner-1',
      lastSeenAt: '2026-12-27T03:00:00.000Z',
      name: 'n8n',
      repositories: [{ id: 'repository-1', name: 'ezrepo', owner: 'tobiaswaelde', repairRules: [] }],
      revokedAt: null,
      tokenPrefix: null,
    };
    runners = [runner];
    return route.fulfill({ json: runner, status: 201 });
  });
  let token: unknown;
  await page.route('**/api/v1/api-tokens', (route) => {
    token = route.request().postDataJSON();
    return route.fulfill({ json: { token: 'ezrepo_api_one_time_secret' }, status: 201 });
  });

  await page.goto('/admin/settings/runners');
  await expect(page.getByText('No runners exist.')).toBeVisible();
  await page.getByRole('button', { name: 'Add runner' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox', { name: 'Name' }).fill('n8n');
  await dialog.getByLabel('Repositories').click();
  await page.getByRole('option', { name: 'tobiaswaelde/ezrepo' }).click();
  await page.keyboard.press('Escape');
  await dialog.getByRole('button', { name: 'Add runner' }).click();

  await expect(dialog.getByRole('heading', { name: 'Create a token for n8n' })).toBeVisible();
  expect(created).toEqual({ name: 'n8n', repositoryIds: ['repository-1'] });
  await expect(dialog).toContainText('stops working if your account is deleted or loses the administrator role');
  await expect(dialog.getByRole('checkbox', { name: /^Read/ })).toHaveCount(0);
  await expect(dialog.getByRole('checkbox', { name: 'Work on approved issues with an agent' })).toHaveCount(0);
  await dialog.getByRole('textbox', { name: 'Token name' }).fill('n8n');
  await dialog.getByRole('checkbox', { name: 'Report packages and apply approved updates' }).click();
  await dialog.getByRole('checkbox', { name: 'Merge approved pull requests' }).click();
  await page.screenshot({ path: testInfo.outputPath('runner-token.png') });
  await dialog.getByRole('button', { name: 'Create token' }).click();
  await expect(dialog.getByRole('textbox', { name: 'API token' })).toHaveValue('ezrepo_api_one_time_secret');
  expect(token).toEqual({
    allRepositories: true,
    expiresAt: null,
    name: 'n8n',
    permissions: ['runner:packages', 'runner:merge'],
    repositoryIds: [],
    runnerId: 'runner-1',
  });
  await dialog.getByRole('button', { name: 'Done' }).click();

  const runner = page.getByRole('listitem').filter({ hasText: 'n8n' });
  await expect(runner).toContainText('tobiaswaelde/ezrepo');
  await expect(runner).toContainText('Last contact');
  await expect(page.getByText('ezrepo_api_one_time_secret')).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('runners.png') });

  page.once('dialog', (confirmation) => confirmation.accept());
  await runner.getByRole('button', { name: 'Revoke' }).click();
  await expect(runner).toContainText('Revoked');
  await expect(runner.getByRole('button')).toHaveCount(0);
});

test('keeps managers out of runner administration', async ({ page }) => {
  await mockShell(page, 'MANAGER');

  await page.goto('/admin/settings/runners');

  await expect(page).not.toHaveURL(/runners/);
  await expect(page.getByRole('heading', { name: 'Runners' })).toHaveCount(0);
});
