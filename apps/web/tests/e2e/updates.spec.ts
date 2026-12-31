import { expect, test, type Page } from '@playwright/test';

const updates = [
  {
    activeRequestId: null,
    activeRequestState: null,
    createdAt: '2026-12-27T01:00:00.000Z',
    currentVersion: '7.1.0',
    fixesSecurityAlert: true,
    id: 'update-1',
    manager: 'npm',
    manifest: 'apps/web/package.json',
    newVersion: '7.1.2',
    packageName: 'vite',
    repositoryId: 'repository-1',
    repositoryName: 'ezrepo',
    repositoryOwner: 'tobiaswaelde',
    updateType: 'PATCH',
  },
  {
    activeRequestId: null,
    activeRequestState: null,
    createdAt: '2026-12-27T01:00:00.000Z',
    currentVersion: '5.4.0',
    fixesSecurityAlert: false,
    id: 'update-2',
    manager: 'github-actions',
    manifest: '.github/workflows/ci.yml',
    newVersion: '6.0.0',
    packageName: 'actions/checkout',
    repositoryId: 'repository-2',
    repositoryName: 'website',
    repositoryOwner: 'tobiaswaelde',
    updateType: 'MAJOR',
  },
];
const inventories = [
  {
    capturedAt: '2026-12-27T01:00:00.000Z',
    outdated: false,
    repositoryId: 'repository-1',
    repositoryName: 'ezrepo',
    repositoryOwner: 'tobiaswaelde',
  },
  {
    capturedAt: '2026-12-20T01:00:00.000Z',
    outdated: true,
    repositoryId: 'repository-2',
    repositoryName: 'website',
    repositoryOwner: 'tobiaswaelde',
  },
];

/** Mock the authenticated shell and the package-update API, and collect the requested filters. */
async function mockUpdates(
  page: Page,
  role: 'MANAGER' | 'VIEWER',
  items: Array<Omit<(typeof updates)[number], 'fixesSecurityAlert'> & { fixesSecurityAlert: boolean | null }>,
  overview: object,
): Promise<string[]> {
  const filters: string[] = [];
  const meta = { hasNextPage: false, hasPrevPage: false, itemCount: items.length, page: 1, pageCount: 1, perPage: 25 };
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({ json: { id: 'user', role, username: 'user' } }));
  await page.route('**/api/v1/settings', (route) =>
    route.fulfill({ json: { dateTimeFormat: 'LOCALE_MEDIUM', workflowRunRetentionDays: 90 } }),
  );
  await page.route('**/api/v1/dashboard/awaiting-approval', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/workflow-runs/needs-attention**', (route) =>
    route.fulfill({ json: { items: [], meta: { ...meta, itemCount: 0 } } }),
  );
  await page.route('**/api/v1/version/latest', (route) => route.fulfill({ json: { latest: null } }));
  await page.route('**/api/v1/update-requests/repositories', (route) => route.fulfill({ json: [] }));
  await page.route(/\/api\/v1\/update-requests\?/, (route) => route.fulfill({ json: { items: [], meta } }));
  await page.route('**/api/v1/package-updates/overview', (route) => route.fulfill({ json: overview }));
  await page.route(/\/api\/v1\/package-updates(?:\?.*)?$/, (route) => {
    filters.push(new URL(route.request().url()).searchParams.get('where') ?? '');
    return route.fulfill({ json: { items, meta } });
  });
  return filters;
}

test('lists updates with security and outdated markers and applies filters', async ({ page }, testInfo) => {
  const overview = { available: 2, inventories, major: 1, managers: ['github-actions', 'npm'], security: 1 };
  const filters = await mockUpdates(page, 'MANAGER', updates, overview);

  await page.goto('/updates');

  await expect(page.getByRole('heading', { name: 'Package updates' })).toBeVisible();
  const security = page.getByRole('row', { name: /vite/ });
  await expect(security).toContainText('7.1.0');
  await expect(security).toContainText('7.1.2');
  await expect(security).toContainText('Security');
  await expect(security).toContainText('apps/web/package.json');
  await expect(page.getByRole('row', { name: /actions\/checkout/ })).toContainText('Major');
  await expect(page.getByText(/more than 48 hours old: tobiaswaelde\/website/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Package updates' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('updates.png') });

  await page.getByRole('textbox', { name: 'Search packages' }).fill('vite');
  await expect.poll(() => filters.at(-1)).toContain('"contains":"vite"');
  await page.getByRole('switch', { name: 'Security updates only' }).click();
  await expect.poll(() => filters.at(-1)).toContain('"fixesSecurityAlert":true');

  await page.setViewportSize({ height: 844, width: 390 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('updates-mobile.png') });
});

test('opens the updates of one repository from a notification link', async ({ page }) => {
  const overview = { available: 2, inventories, major: 1, managers: ['npm'], security: 1 };
  const filters = await mockUpdates(page, 'MANAGER', updates.slice(0, 1), overview);

  await page.goto('/updates?repositoryId=repository-1');

  await expect.poll(() => filters.at(-1)).toContain('"repositoryId":"repository-1"');
  await page.getByRole('link', { name: 'Show all repositories' }).click();
  await expect.poll(() => filters.at(-1)).not.toContain('repository-1');
});

test('hides security information from viewers', async ({ page }) => {
  const overview = { available: 1, inventories: inventories.slice(0, 1), major: 0, managers: ['npm'], security: null };
  await mockUpdates(page, 'VIEWER', [{ ...updates[0]!, fixesSecurityAlert: null }], overview);

  await page.goto('/updates');

  await expect(page.getByRole('row', { name: /vite/ })).toBeVisible();
  await expect(page.getByText('Security', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('switch', { name: 'Security updates only' })).toHaveCount(0);
  await expect(page.getByText('Outdated data')).toHaveCount(0);
});

test('explains the empty page to users without package data', async ({ page }, testInfo) => {
  await mockUpdates(page, 'VIEWER', [], { available: 0, inventories: [], major: 0, managers: [], security: null });

  await page.goto('/updates');

  await expect(page.getByText('No package data yet')).toBeVisible();
  await expect(page.getByText('No package updates match.')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('updates-empty.png') });
});
