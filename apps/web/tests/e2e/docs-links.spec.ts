import { expect, test, type Page } from '@playwright/test';

import { docsLinks, docsUrl, type DocsArea } from '../../app/util/docs-links';
import { mockTable } from './tables.fixture';
import { expectNoHorizontalOverflow, mockWorkspace, repository } from './workspace.fixture';

/** Areas by page. The banner for a missing database update has its own test. */
const areasByPage: Record<string, Partial<Record<DocsArea, string>>> = {
  '/admin/providers': { providerAccounts: 'provider accounts' },
  '/admin/settings': { password: 'password', profile: 'profile' },
  '/admin/settings/api-tokens': { apiTokens: 'API tokens' },
  '/admin/settings/authentication': { singleSignOn: 'single sign-on' },
  '/admin/settings/mcp': { mcpTokens: 'MCP access' },
  '/admin/settings/runners': { runners: 'runners' },
  '/admin/settings/system': { statusLabels: 'status labels', systemSettings: 'system settings' },
  '/admin/users': { users: 'users and roles' },
  '/notifications': { browserPush: 'browser notifications', notificationChannels: 'notification channels' },
  '/repositories/repository-1/automation': {
    aiRepair: 'AI repair',
    automation: 'automation',
    packageUpdates: 'package updates',
  },
  '/repositories/repository-1/members': { members: 'repository members' },
  '/repositories/repository-1/settings': { repository: 'repository settings', workflowFilters: 'workflow filters' },
  '/repositories/repository-1/webhook': { webhook: 'webhook' },
};
const dialogAreas: Partial<Record<DocsArea, string>> = {
  guides: 'help and guides',
  mcpAdministration: 'MCP administration',
  providerOauth: 'provider OAuth',
};

/** Open an empty workspace whose repository allows updates, because only then the AI settings appear. */
async function mockAreas(page: Page): Promise<void> {
  await mockWorkspace(page);
  await page.route('**/api/v1/repositories/repository-1', (route) =>
    route.fulfill({ json: { ...repository, updatesEnabled: true } }),
  );
}

function docsLink(page: Page, name: string) {
  return page.getByRole('link', { exact: true, name: `Open documentation for ${name} (new tab)` });
}

/** Compare the link of an area with the map. */
async function expectDocsLink(page: Page, area: string, name: string): Promise<void> {
  const link = docsLink(page, name).first();
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute('href', docsUrl(area as DocsArea));
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', 'noopener');
}

test('every area of the map has a link', () => {
  const tested = [...Object.values(areasByPage), dialogAreas].flatMap((areas) => Object.keys(areas));
  expect([...tested, 'databaseUpdate'].sort()).toEqual(Object.keys(docsLinks).sort());
});

for (const [path, areas] of Object.entries(areasByPage)) {
  test(`${path} links to the documentation of its areas`, async ({ page }, testInfo) => {
    await mockAreas(page);
    await page.goto(path);
    for (const [area, name] of Object.entries(areas)) await expectDocsLink(page, area, name);
    for (const width of [360, 1440]) {
      await page.setViewportSize({ height: 900, width });
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`docs-links-${width}.png`) });
    }
  });
}

test('dialogs link to the documentation of their area', async ({ page }, testInfo) => {
  await mockAreas(page);
  await mockTable(page, 'users', {
    rows: [{ firstName: null, id: 'user-2', lastName: null, role: 'VIEWER', username: 'viewer' }],
  });
  await page.goto('/admin/providers?dialog=add');
  await expectDocsLink(page, 'providerOauth', 'provider OAuth');
  await expect(docsLink(page, 'provider OAuth')).not.toBeFocused();
  await page.screenshot({ path: testInfo.outputPath('provider-dialog.png') });
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.goto('/admin/users');
  await page.getByRole('button', { name: 'Manage MCP tokens' }).click();
  await expectDocsLink(page, 'mcpAdministration', 'MCP administration');
  await page.screenshot({ path: testInfo.outputPath('token-dialog.png') });
  await page.goto('/admin/settings');
  await page.getByRole('button', { exact: true, name: 'Help' }).click();
  await expectDocsLink(page, 'guides', 'help and guides');
});

test('opens a new tab from the keyboard and does not submit the form', async ({ context, page }) => {
  await context.route(`${new URL(docsUrl('aiRepair')).origin}/**`, (route) =>
    route.fulfill({ body: '<title>Documentation</title>', contentType: 'text/html' }),
  );
  await mockAreas(page);
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET') writes.push(request.url());
  });
  await page.goto('/repositories/repository-1/automation');
  const link = docsLink(page, 'AI repair');
  await link.focus();
  await expect(page.getByRole('tooltip')).toContainText('Open documentation for AI repair');
  const opened = context.waitForEvent('page');
  await page.keyboard.press('Enter');
  const documentation = await opened;
  await expect(documentation).toHaveTitle('Documentation');
  expect(documentation.url()).toBe(docsUrl('aiRepair'));
  expect(new URL(page.url()).pathname).toBe('/repositories/repository-1/automation');
  expect(writes).toEqual([]);
});
