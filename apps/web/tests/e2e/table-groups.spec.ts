import { expect, test, type Page } from '@playwright/test';

import {
  expectUniqueRows,
  group,
  groupBy,
  mockLiveUpdates,
  mockTable,
  scrollToEnd,
  type TableRow,
} from './tables.fixture';
import { mockWorkspace } from './workspace.fixture';

const timestamp = '2026-09-12T08:00:00.000Z';
const repositoryLabels = { 'repository-1': 'acme/shop', 'repository-2': 'acme/tools' };

/** Create issues or pull requests of two repositories, some of them without an author. */
function createWorkItems(count: number): TableRow[] {
  return Array.from({ length: count }, (_, index) => ({
    author: index % 3 ? { avatarUrl: null, displayName: 'Taylor', url: null, username: 'taylor' } : null,
    authorId: index % 3 ? 'author-1' : null,
    draft: index % 2 === 0,
    id: `item-${index}`,
    labels: [],
    milestone: null,
    number: String(index),
    providerType: index % 2 ? 'GITLAB' : 'GITHUB',
    providerUpdatedAt: timestamp,
    repositoryId: index % 2 ? 'repository-2' : 'repository-1',
    repositoryName: index % 2 ? 'tools' : 'shop',
    repositoryOwner: 'acme',
    state: index % 4 ? 'OPEN' : 'CLOSED',
    title: `Entry ${String(index).padStart(3, '0')}`,
    url: 'https://github.test/acme/shop/issues/1',
    workflowApprovalRequired: false,
    workflowStatus: index % 4 ? 'SUCCESS' : 'FAILED',
  }));
}

/** Create a workflow run with a numbered title. */
function createRun(index: number): TableRow {
  return {
    completedAt: timestamp,
    displayTitle: `Run ${String(index).padStart(3, '0')}`,
    durationMs: 90_000,
    id: `run-${index}`,
    providerType: 'GITHUB',
    repositoryId: index % 2 ? 'repository-2' : 'repository-1',
    repositoryName: index % 2 ? 'tools' : 'shop',
    repositoryOwner: 'acme',
    status: index % 4 ? 'SUCCESS' : 'FAILED',
    url: 'https://github.test/acme/shop/actions/runs/1',
    workflowId: index % 2 ? 'workflow-2' : 'workflow-1',
    workflowName: index % 2 ? 'Release' : 'Build',
  };
}

/** Start with a loading mode and grouping that were chosen before. */
async function restoreTable(page: Page, name: string, mode: string, grouping: string[]): Promise<void> {
  await page.addInitScript(
    ([key, loadingMode, fields]) => {
      localStorage.setItem(`table:${key}:loading-mode`, loadingMode!);
      localStorage.setItem(`table:${key}:grouping`, fields!);
    },
    [name, mode, JSON.stringify(grouping)],
  );
}

test('groups issues by state, repository, author, and provider', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'issues', {
    labels: { authorId: { 'author-1': 'taylor' }, repositoryId: repositoryLabels },
    rows: createWorkItems(12),
  });
  await page.goto('/issues');
  await groupBy(page, 'Author');
  await expect(group(page, 'Without author', 4)).toBeVisible();
  await expect(group(page, 'taylor', 8)).toBeVisible();
  await group(page, 'taylor', 8).click();
  await expect(page.getByRole('link', { name: /^Entry \d+$/ })).toHaveCount(8);
  // The rows leave the grouping column blank instead of repeating the raw value.
  await expect(page.getByRole('row').getByText('author-1', { exact: true })).toHaveCount(0);

  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  await page.getByRole('button', { name: 'Clear grouping' }).click();
  await page.keyboard.press('Escape');
  await groupBy(page, 'State', 'Provider');
  await group(page, 'Closed', 3).click();
  await expect(group(page, 'GitHub', 3)).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Work overview' }).getByText('Open issues', { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  await page.getByRole('button', { name: 'Clear grouping' }).click();
  await page.keyboard.press('Escape');
  await groupBy(page, 'Repository');
  await group(page, 'acme/tools', 6).click();
  await expect(page.getByRole('link', { name: 'Entry 001' })).toHaveAttribute('href', '/issues/item-1');
  await expect(page.getByRole('link', { name: 'Entry 000' })).toHaveCount(0);
});

test('groups pull requests by repository and workflow status within the filters of the address', async ({ page }) => {
  await restoreTable(page, 'pull-requests', 'infinite', ['repositoryId', 'workflowStatus']);
  await mockWorkspace(page);
  const table = await mockTable(page, 'pull-requests', {
    labels: { repositoryId: repositoryLabels },
    rows: createWorkItems(12),
  });
  await page.goto('/pull-requests?preset=open');
  await expect(group(page, 'acme/shop', 3)).toBeVisible();
  await group(page, 'acme/tools', 6).click();
  await group(page, 'Successful', 6).click();
  await expect(page.getByRole('link', { name: /^Entry/ })).toHaveCount(6);
  expect(table.requests.every((url) => url.searchParams.get('where')?.includes('OPEN'))).toBe(true);
});

test('updates loaded workflow runs without a duplicate and without moving the view', async ({ page }) => {
  await restoreTable(page, 'workflow-runs', 'infinite', []);
  await mockWorkspace(page);
  const finishSync = await mockLiveUpdates(page);
  const table = await mockTable(page, 'workflow-runs', {
    rows: Array.from({ length: 120 }, (_, index) => createRun(index)),
  });
  await page.goto('/workflow-runs');
  const titles = page.getByText(/^Run \d+$/);
  await expect(titles).toHaveCount(25);
  await scrollToEnd(page);
  await expect(titles).toHaveCount(50);
  const visibleTitle = page.getByText('Run 020', { exact: true });
  await expect(visibleTitle).toBeInViewport();
  const position = await visibleTitle.boundingBox();

  table.rows.unshift(createRun(900), createRun(901));
  table.rows[3]!.status = 'RUNNING';
  await finishSync();
  await expect(page.getByText('Run 900', { exact: true })).toBeAttached();
  await expect(page.getByText('of 122 loaded')).toBeVisible();
  await expectUniqueRows(titles, 50);
  expect(await visibleTitle.boundingBox()).toEqual(position);

  // The new entries moved known rows into the next batch.
  table.rows.unshift(createRun(902));
  await scrollToEnd(page);
  await expect.poll(() => titles.count()).toBeGreaterThan(70);
  const names = await titles.allInnerTexts();
  expect(new Set(names).size).toBe(names.length);
});

test('loads 1,000 runs without a duplicate or a gap', async ({ page }) => {
  await restoreTable(page, 'workflow-runs', 'infinite', []);
  await page.addInitScript(() => localStorage.setItem('table:workflow-runs:items-per-page', '100'));
  await mockWorkspace(page);
  const rows = Array.from({ length: 1_000 }, (_, index) => createRun(index));
  await mockTable(page, 'workflow-runs', { rows });
  await page.goto('/workflow-runs');
  const titles = page.getByText(/^Run \d+$/);
  await expect
    .poll(
      async () => {
        await scrollToEnd(page);
        return titles.count();
      },
      { timeout: 20_000 },
    )
    .toBe(1_000);
  expect(await titles.allInnerTexts()).toEqual(rows.map(({ displayTitle }) => displayTitle));
});

test('keeps open groups of workflow runs during live updates', async ({ page }) => {
  await restoreTable(page, 'workflow-runs', 'pagination', ['workflowId', 'status']);
  await mockWorkspace(page);
  const finishSync = await mockLiveUpdates(page);
  const table = await mockTable(page, 'workflow-runs', {
    labels: { workflowId: { 'workflow-1': 'acme/shop: Build', 'workflow-2': 'acme/tools: Release' } },
    rows: Array.from({ length: 8 }, (_, index) => createRun(index)),
  });
  await page.goto('/workflow-runs');
  await group(page, 'acme/shop: Build', 4).click();
  await group(page, 'Failed', 2).click();
  await expect(page.getByText('Run 000', { exact: true })).toBeVisible();

  table.rows.push(createRun(12));
  await finishSync();
  await expect(group(page, 'acme/shop: Build', 5)).toHaveAttribute('aria-expanded', 'true');
  await expect(group(page, 'Failed', 3)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('Run 012', { exact: true })).toBeVisible();
  await expect(group(page, 'acme/tools: Release', 4)).toHaveAttribute('aria-expanded', 'false');
});

test('groups runs that need attention by repository', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'workflow-runs/needs-attention', {
    labels: { repositoryId: repositoryLabels },
    rows: Array.from({ length: 6 }, (_, index) => createRun(index)),
  });
  await page.goto('/workflow-runs/needs-attention');
  await groupBy(page, 'Repository');
  await group(page, 'acme/tools', 3).click();
  await expect(page.getByText('Run 001', { exact: true })).toBeVisible();
});

/** Create package updates of two repositories. */
function createUpdates(count: number): TableRow[] {
  return Array.from({ length: count }, (_, index) => ({
    activeRequestId: null,
    activeRequestState: null,
    createdAt: timestamp,
    currentVersion: '1.0.0',
    fixesSecurityAlert: index % 4 === 0,
    id: `update-${index}`,
    manager: 'npm',
    manifest: 'package.json',
    newVersion: `1.0.${index}`,
    packageName: `package-${String(index).padStart(3, '0')}`,
    providerType: 'GITHUB',
    repositoryId: index % 2 ? 'repository-2' : 'repository-1',
    repositoryName: index % 2 ? 'tools' : 'shop',
    repositoryOwner: 'acme',
    state: 'AVAILABLE',
    updateType: index % 2 ? 'MINOR' : 'PATCH',
  }));
}

/** Answer the summary of package updates with or without access to security alerts. */
async function mockUpdateOverview(page: Page, security: number | null): Promise<void> {
  await page.route('**/api/v1/package-updates/overview', (route) =>
    route.fulfill({ json: { available: 0, inventories: [], major: 0, managers: [], security } }),
  );
}

test('approves the update of a group from a later batch', async ({ page }) => {
  await restoreTable(page, 'package-updates', 'infinite', ['repositoryId', 'updateType']);
  await mockWorkspace(page);
  await mockUpdateOverview(page, 1);
  await page.route('**/api/v1/update-requests/repositories', (route) =>
    route.fulfill({
      json: Object.entries(repositoryLabels).map(([repositoryId, name]) => ({
        blocker: null,
        canManage: true,
        repositoryId,
        repositoryName: name.split('/')[1],
        repositoryOwner: 'acme',
      })),
    }),
  );
  await mockTable(page, 'package-updates', { labels: { repositoryId: repositoryLabels }, rows: createUpdates(80) });
  const approvals: unknown[] = [];
  await page.route('**/api/v1/update-requests', (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    approvals.push(route.request().postDataJSON());
    return route.fulfill({ json: { id: 'request-1' } });
  });
  await page.goto('/updates');
  await group(page, 'acme/tools', 40).click();
  await group(page, 'Minor', 40).click();
  const approve = page.getByRole('button', { name: /^Approve package-/ });
  await expect
    .poll(async () => {
      await scrollToEnd(page);
      return approve.count();
    })
    .toBe(40);
  await page.getByRole('button', { name: 'Approve package-079 1.0.79' }).click();
  const dialog = page.getByRole('dialog');
  // One planned pull request with one update.
  await expect(dialog.getByRole('list', { name: 'Planned pull requests' }).locator('> li')).toHaveCount(1);
  await expect(dialog.getByText(/^package-/)).toHaveText(['package-079']);
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect.poll(() => JSON.stringify(approvals)).toContain('"update-79"');
  expect(JSON.stringify(approvals)).not.toContain('update-77');
});

test('offers security updates as a group only with access to alerts', async ({ page }) => {
  await mockWorkspace(page);
  await mockUpdateOverview(page, 3);
  await mockTable(page, 'package-updates', { rows: createUpdates(12) });
  await page.goto('/updates');
  await expect(page.getByRole('switch', { name: 'Security updates only' })).toBeVisible();
  await groupBy(page, 'Security updates');
  await expect(group(page, 'Yes', 3)).toBeVisible();

  await mockUpdateOverview(page, null);
  await page.reload();
  await expect(page.getByText('package-000')).toBeVisible();
  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  await page.getByRole('combobox', { name: 'Select field' }).click();
  await expect(page.getByRole('option', { name: 'Type', exact: true })).toBeVisible();
  await expect(page.getByRole('option', { name: 'Security updates' })).toHaveCount(0);
});

test('keeps the rows reachable below long messages', async ({ page }) => {
  await mockWorkspace(page);
  await mockUpdateOverview(page, 1);
  await page.route('**/api/v1/update-requests/repositories', (route) =>
    route.fulfill({
      json: Array.from({ length: 100 }, (_, index) => ({
        blocker: 'UPDATES_DISABLED',
        canManage: true,
        repositoryId: `repository-${index}`,
        repositoryName: `project-${index}`,
        repositoryOwner: 'acme',
      })),
    }),
  );
  await mockTable(page, 'package-updates', { rows: createUpdates(3) });
  await page.goto('/updates');
  await expect(page.getByText('project-99')).toBeAttached();
  await page.getByText('package-000').scrollIntoViewIfNeeded();
  await expect(
    page
      .getByRole('button', { name: /^Approve package-/ })
      .or(page.getByText('1.0.2'))
      .first(),
  ).toBeInViewport();
  const rows = page.locator('[data-table] [role="region"]');
  await expect.poll(() => rows.evaluate((element) => element.clientHeight)).toBeGreaterThan(200);
});

test('groups only the alerts of the opened kind', async ({ page }) => {
  await mockWorkspace(page);
  const alerts = Array.from({ length: 9 }, (_, index) => ({
    ecosystem: 'npm',
    id: `alert-${index}`,
    kind: index % 3 ? 'DEPENDENCY' : 'CODE',
    packageName: 'vite',
    providerType: 'GITHUB',
    providerUpdatedAt: timestamp,
    providerUrl: 'https://github.test/alert',
    repositoryId: 'repository-1',
    repositoryName: 'shop',
    repositoryOwner: 'acme',
    severity: index % 2 ? 'HIGH' : 'LOW',
    state: 'OPEN',
    title: `Alert ${index}`,
    tool: 'CodeQL',
  }));
  await mockTable(page, 'security-alerts', { labels: { repositoryId: repositoryLabels }, rows: alerts });
  await page.goto('/alerts/dependencies');
  await groupBy(page, 'Severity');
  await expect(group(page, 'High', 3)).toBeVisible();
  await group(page, 'Low', 3).click();
  await expect(page.getByRole('link', { name: 'Alert 2' })).toHaveAttribute('href', '/alerts/alert-2');

  await page.goto('/alerts/code');
  await groupBy(page, 'Tool');
  await expect(group(page, 'CodeQL', 3)).toBeVisible();
});

test('keeps notification channels in the right group after their actions', async ({ page }) => {
  await mockWorkspace(page);
  const table = await mockTable(page, 'notification-channels/query', {
    rows: Array.from({ length: 5 }, (_, index) => ({
      browserRecipients: [],
      canManage: true,
      deliveryMode: 'IMMEDIATE',
      enabled: index > 0,
      eventSubscriptions: [],
      id: `channel-${index}`,
      name: `Channel ${index}`,
      type: 'GOTIFY',
      updatedAt: timestamp,
      urgentSeverity: 'NONE',
      urlScheme: 'gotify',
    })),
  });
  let tests = 0;
  await page.route('**/api/v1/notification-channels/channel-1**', (route) => {
    if (route.request().url().endsWith('/test')) {
      tests += 1;
      return route.fulfill({ json: { status: 'DELIVERED' } });
    }
    table.rows[1]!.enabled = false;
    return route.fulfill({ json: {} });
  });
  await page.goto('/notifications');
  await groupBy(page, 'Status');
  await group(page, 'Enabled', 4).click();
  const channel = page.getByRole('row').filter({ hasText: 'Channel 1' });
  await channel.getByRole('button', { name: 'Send test notification' }).click();
  await expect(page.getByText('The test notification was delivered.', { exact: true }).first()).toBeVisible();
  expect(tests).toBe(1);

  await channel.getByRole('button', { name: 'Disable channel' }).click();
  await expect(group(page, 'Enabled', 3)).toHaveAttribute('aria-expanded', 'true');
  await expect(channel).toHaveCount(0);
  await group(page, 'Disabled', 2).click();
  await expect(channel).toBeVisible();
});

test('groups the delivery history by channel and event', async ({ page }) => {
  await restoreTable(page, 'notification-deliveries', 'pagination', ['notificationChannelId', 'eventType']);
  await mockWorkspace(page);
  await mockTable(page, 'notification-deliveries/query', {
    labels: { notificationChannelId: { 'channel-1': 'Team chat' } },
    rows: Array.from({ length: 6 }, (_, index) => ({
      attempts: [],
      createdAt: timestamp,
      dueAt: null,
      eventType: index % 3 ? 'ISSUE_OPENED' : null,
      finalError: null,
      id: `delivery-${index}`,
      kind: 'EVENT',
      nextAttemptAt: null,
      notificationChannelId: 'channel-1',
      notificationChannelName: 'Team chat',
      repositoryName: null,
      status: 'DELIVERED',
      subjectTitle: `Subject ${index}`,
      subjectUrl: null,
    })),
  });
  await page.goto('/notifications/history');
  await group(page, 'Team chat', 6).click();
  await expect(group(page, 'Without event', 2)).toBeVisible();
  await group(page, 'New issue', 4).click();
  await page.getByRole('row').filter({ hasText: 'Subject 4' }).getByRole('button').click();
  await expect(page.getByRole('dialog', { name: 'Delivery details' })).toBeVisible();
});

test('groups users by role and removes a deleted user from the group', async ({ page }) => {
  await mockWorkspace(page);
  const table = await mockTable(page, 'users', {
    rows: Array.from({ length: 4 }, (_, index) => ({
      authProvider: 'LOCAL',
      createdAt: timestamp,
      id: `user-${index}`,
      role: index ? 'VIEWER' : 'MANAGER',
      updatedAt: timestamp,
      username: `member-${index}`,
    })),
  });
  await page.route('**/api/v1/users/user-2', (route) => {
    table.rows.splice(2, 1);
    return route.fulfill({ status: 204 });
  });
  await page.route('**/api/v1/api-tokens', (route) => route.fulfill({ json: [] }));
  await page.goto('/admin/users');
  await groupBy(page, 'Role');
  await group(page, 'Viewer', 3).click();
  await page.getByRole('row').filter({ hasText: 'member-2' }).getByRole('button', { name: 'Delete' }).click();
  await expect(group(page, 'Viewer', 2)).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByText('member-2')).toHaveCount(0);
});

test('groups provider accounts by type', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'provider-accounts', {
    rows: ['GITHUB', 'GITHUB', 'FORGEJO'].map((providerType, index) => ({
      baseUrl: null,
      displayName: `Account ${index}`,
      enabled: true,
      id: `provider-${index}`,
      lastSyncAt: null,
      providerType,
    })),
  });
  await page.goto('/admin/providers');
  await groupBy(page, 'Provider type');
  await group(page, 'Forgejo', 1).click();
  await expect(page.getByText('Account 2')).toBeVisible();
});
