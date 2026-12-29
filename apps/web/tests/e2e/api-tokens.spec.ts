import { expect, test, type Page } from '@playwright/test';

const createdAt = '2026-12-29T08:00:00.000Z';
const user = {
  authProvider: 'LOCAL',
  createdAt,
  firstName: null,
  id: 'user-1',
  lastName: null,
  updatedAt: createdAt,
  username: 'alex',
};

/** Describe a stored token. */
function describeToken(overrides: object): object {
  return {
    allRepositories: true,
    createdAt,
    expiresAt: null,
    id: 'token-1',
    lastUsedAt: null,
    name: 'Reports',
    permissions: ['work-items:read'],
    repositoryIds: [],
    revokedAt: null,
    runnerId: null,
    runnerName: null,
    tokenPrefix: 'ezrepo_api_abcdefghi',
    userId: user.id,
    username: user.username,
    ...overrides,
  };
}

/** Mock the authenticated shell and two visible repositories. */
async function mockShell(page: Page, role: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER', items: object[] = []): Promise<void> {
  const list = {
    items,
    meta: { hasNextPage: false, hasPrevPage: false, itemCount: items.length, page: 1, pageCount: 1, perPage: 25 },
  };
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/**', (route) => route.fulfill({ json: list }));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { ...user, role } }));
  await page.route('**/api/v1/settings', (route) =>
    route.fulfill({ json: { dateTimeFormat: 'LOCALE_MEDIUM', workflowRunRetentionDays: 90 } }),
  );
  await page.route('**/api/v1/dashboard/awaiting-approval', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/version/latest', (route) => route.fulfill({ json: { latest: null } }));
}

const repositories = [
  { id: 'repository-1', name: 'api', owner: 'octo' },
  { id: 'repository-2', name: 'web', owner: 'octo' },
];

test('creates a token for selected permissions and repositories, shows it once, and revokes it', async ({
  page,
}, testInfo) => {
  await mockShell(page, 'MANAGER', repositories);
  let tokens: object[] = [];
  let input: unknown;
  let release: (() => void) | undefined;
  const gate = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/api\/v1\/api-tokens(?:\/token-1)?$/, async (route) => {
    const method = route.request().method();
    if (method === 'GET') return route.fulfill({ json: tokens });
    if (method === 'DELETE') {
      tokens = [describeToken({ revokedAt: createdAt })];
      return route.fulfill({ status: 204 });
    }
    input = route.request().postDataJSON();
    await gate;
    const token = describeToken(input as object);
    tokens = [token];
    return route.fulfill({ json: { ...token, token: 'ezrepo_api_one_time_secret' }, status: 201 });
  });

  await page.goto('/admin/settings/api-tokens');
  await expect(page.getByText('You have no API tokens.')).toBeVisible();
  await page.getByRole('button', { name: 'Create token' }).click();
  const dialog = page.getByRole('dialog');
  const create = dialog.getByRole('button', { name: 'Create token' });
  await dialog.getByRole('textbox', { name: 'Token name' }).fill('Reports');
  await expect(create).toBeDisabled();
  await expect(dialog.getByRole('checkbox', { name: /runner|label/i })).toHaveCount(0);
  await dialog.getByRole('checkbox', { name: 'Read issues and pull requests' }).click();
  await dialog.getByRole('checkbox', { name: 'Read security alerts' }).click();
  await expect(create).toBeEnabled();
  await dialog.getByRole('checkbox', { name: 'All repositories' }).click();
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Repositories', { exact: true }).click();
  await page.getByRole('option', { name: 'octo/web' }).click();
  await page.keyboard.press('Escape');
  await page.screenshot({ path: testInfo.outputPath('api-token-form.png') });
  await create.click();
  await expect(create).toBeDisabled();
  release?.();

  await expect(dialog.getByRole('textbox', { name: 'API token' })).toHaveValue('ezrepo_api_one_time_secret');
  expect(input).toEqual({
    allRepositories: false,
    expiresAt: null,
    name: 'Reports',
    permissions: ['work-items:read', 'security-alerts:read'],
    repositoryIds: ['repository-2'],
    runnerId: null,
  });
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('ezrepo_api_one_time_secret')).toHaveCount(0);
  const item = page.getByRole('listitem').filter({ hasText: 'Reports' });
  await expect(item).toContainText('1 repository');

  page.once('dialog', (confirmation) => confirmation.accept());
  await item.getByRole('button', { name: 'Revoke' }).click();
  await expect(item).toContainText('Revoked');
  await expect(item.getByRole('button')).toHaveCount(0);
});

test('offers viewers only permissions that they have', async ({ page }) => {
  await mockShell(page, 'VIEWER', repositories);
  await page.route('**/api/v1/api-tokens', (route) => route.fulfill({ json: [] }));

  await page.goto('/admin/settings/api-tokens');
  await page.getByRole('button', { name: 'Create token' }).click();

  await expect(page.getByRole('checkbox', { name: 'Read package updates' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Read security alerts' })).toHaveCount(0);
});

for (const [language, width] of [
  ['en', 360],
  ['de', 360],
  ['en', 768],
  ['de', 1440],
] as const) {
  test(`separates tokens of other users for administrators in ${language} at ${width} pixels`, async ({
    page,
  }, testInfo) => {
    await page.setViewportSize({ height: 900, width });
    await page.addInitScript((locale) => {
      document.cookie = `ezrepo-locale=${locale}; path=/`;
    }, language);
    await mockShell(page, 'SYSTEM_ADMIN');
    await page.route('**/api/v1/api-tokens', (route) =>
      route.fulfill({
        json: [
          describeToken({}),
          describeToken({
            allRepositories: false,
            expiresAt: '2026-01-01T00:00:00.000Z',
            id: 'token-2',
            name: 'Dashboard',
            permissions: ['repositories:read', 'workflow-runs:read'],
            repositoryIds: ['repository-1', 'repository-2'],
            userId: 'user-2',
            username: 'sam',
          }),
          describeToken({
            id: 'token-3',
            name: 'n8n-package-updates-and-status-labels',
            permissions: ['runner:packages', 'runner:labels'],
            runnerId: 'runner-1',
            runnerName: 'Server',
            userId: 'user-3',
            username: 'kim',
          }),
        ],
      }),
    );

    await page.goto('/admin/settings/api-tokens');

    const others = page.getByRole('list', {
      name: language === 'en' ? 'Tokens of other users' : 'Tokens anderer Nutzer',
    });
    await expect(others.getByRole('listitem')).toHaveCount(2);
    await expect(others).toContainText('sam');
    await expect(others).toContainText('Runner: Server');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`api-tokens-${language}-${width}.png`) });
  });
}

test('warns before the owner of a runner token is deleted', async ({ page }) => {
  const owner = { ...user, id: 'user-2', role: 'SYSTEM_ADMIN', username: 'sam' };
  await mockShell(page, 'SYSTEM_ADMIN', [owner]);
  await page.route('**/api/v1/api-tokens', (route) =>
    route.fulfill({
      json: [
        describeToken({ name: 'n8n', runnerId: 'runner-1', runnerName: 'Server', userId: owner.id }),
        describeToken({ id: 'token-2', name: 'old', revokedAt: createdAt, runnerId: 'runner-1', userId: owner.id }),
      ],
    }),
  );
  let deletions = 0;
  await page.route('**/api/v1/users/user-2', (route) => {
    deletions += 1;
    return route.fulfill({ status: 204 });
  });

  await page.goto('/admin/users');
  let message = '';
  page.once('dialog', (confirmation) => {
    message = confirmation.message();
    return confirmation.dismiss();
  });
  await page.getByRole('button', { exact: true, name: 'Delete' }).click();
  await expect.poll(() => message).toBe('Delete sam? These runner tokens stop working: n8n (Server)');
  expect(deletions).toBe(0);

  page.once('dialog', (confirmation) => confirmation.accept());
  await page.getByRole('button', { exact: true, name: 'Delete' }).click();
  await expect.poll(() => deletions).toBe(1);
});
