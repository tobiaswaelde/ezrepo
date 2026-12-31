import { resolve } from 'node:path';

import { expect, test, type Page, type TestInfo } from '@playwright/test';

import { mockGuides } from './guides.fixture';
import { createItem, mockInbox } from './inbox.fixture';
import { group, groupBy, mockLiveUpdates, mockTable, type TableRow } from './tables.fixture';
import { mockWorkspace } from './workspace.fixture';

/** Point in time that all invented records refer to. */
const now = new Date('2026-12-28T14:30:00.000Z');
/** Invented repositories. No screenshot may contain data of real users or repositories. */
const repositories = [
  { id: 'repository-1', name: 'shop', owner: 'example', providerType: 'GITHUB' },
  { id: 'repository-2', name: 'website', owner: 'example', providerType: 'GITHUB' },
  { id: 'repository-3', name: 'billing', owner: 'example', providerType: 'GITLAB' },
  { id: 'repository-4', name: 'infrastructure', owner: 'example', providerType: 'FORGEJO' },
];
const runTitles = [
  'Add an export for orders',
  'Fix the address form on phones',
  'Update dependencies',
  'Show delivery times in the cart',
  'Reduce the size of product images',
  'Deploy to production',
];
const members = [
  { avatarUpdatedAt: null, firstName: 'Mara', lastName: 'Example', userId: 'user-1', username: 'mara' },
  { avatarUpdatedAt: null, firstName: 'Noah', lastName: 'Sample', userId: 'user-2', username: 'noah' },
  { avatarUpdatedAt: null, firstName: 'Lena', lastName: 'Test', userId: 'user-3', username: 'lena' },
];

test.use({ colorScheme: 'dark', locale: 'en-US', timezoneId: 'UTC' });

/** Calculate the time a number of minutes before the invented present. */
function minutesAgo(minutes: number): string {
  return new Date(now.getTime() - minutes * 60_000).toISOString();
}

/** Create one row per index with the repository that belongs to it. */
function createRows(count: number, create: (index: number) => TableRow): TableRow[] {
  return Array.from({ length: count }, (_, index) => {
    const { id, name, owner, providerType } = repositories[index % repositories.length]!;
    return { providerType, repositoryId: id, repositoryName: name, repositoryOwner: owner, ...create(index) };
  });
}

/** Open the application with an invented administrator. */
async function openWorkspace(page: Page): Promise<void> {
  await page.clock.install({ time: now });
  await mockLiveUpdates(page);
  await mockWorkspace(page);
  await mockAdministrator(page);
}

/** Answer with an invented user instead of the one from the shared fixtures. */
async function mockAdministrator(page: Page): Promise<void> {
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      json: {
        authProvider: 'LOCAL',
        avatarUpdatedAt: null,
        firstName: 'Mara',
        id: 'user-1',
        lastName: 'Example',
        role: 'SYSTEM_ADMIN',
        username: 'mara',
      },
    }),
  );
}

/** Save a screenshot for the documentation with `DOCS_SCREENSHOTS=1`, and otherwise only as a test result. */
async function capture(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await expect(page.locator('[data-slot="skeleton"], .animate-pulse')).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
  await page.mouse.move(0, 0);
  const path = process.env.DOCS_SCREENSHOTS
    ? resolve(process.cwd(), `../../docs/public/screenshots/${name}.png`)
    : testInfo.outputPath(`${name}.png`);
  await page.screenshot({ animations: 'disabled', path });
}

/** Create invented workflow runs of all repositories. */
function createRuns(count: number): TableRow[] {
  const statuses = ['SUCCESS', 'SUCCESS', 'FAILED', 'SUCCESS', 'RUNNING', 'SUCCESS', 'CANCELLED', 'SUCCESS'];
  return createRows(count, (index) => {
    const status = statuses[index % statuses.length]!;
    const running = status === 'RUNNING';
    return {
      completedAt: running ? null : minutesAgo(index * 23 + 2),
      displayTitle: runTitles[index % runTitles.length]!,
      durationMs: running ? null : 95_000 + index * 11_000,
      id: `run-${index}`,
      providerCreatedAt: minutesAgo(index * 23 + 7),
      providerRunId: String(4100 - index),
      reviewUrl: null,
      startedAt: minutesAgo(index * 23 + 6),
      status,
      url: `https://github.test/example/runs/${4100 - index}`,
      workflowName: index % 3 ? 'Test' : 'Deploy',
    };
  });
}

/** Create invented pull requests of all repositories. */
function createPullRequests(count: number): TableRow[] {
  const statuses = ['SUCCESS', 'FAILED', 'RUNNING', 'SUCCESS'];
  return createRows(count, (index) => ({
    assignees: [],
    author: { avatarUrl: null, displayName: null, url: null, username: members[index % members.length]!.username },
    closedAt: null,
    draft: index % 5 === 4,
    id: `pull-request-${index}`,
    labels: [{ color: index % 2 ? 'd73a4a' : '1d76db', description: null, name: index % 2 ? 'bug' : 'enhancement' }],
    mergedAt: null,
    number: String(264 - index * 3),
    providerCreatedAt: minutesAgo(index * 310 + 90),
    providerUpdatedAt: minutesAgo(index * 95 + 12),
    sourceBranch: `feature/${index}`,
    state: 'OPEN',
    targetBranch: 'main',
    title: runTitles[index % runTitles.length]!,
    url: `https://github.test/example/pull/${264 - index * 3}`,
    workflowApprovalRequired: false,
    workflowStatus: statuses[index % statuses.length]!,
  }));
}

test('shows the sign-in page', async ({ page }, testInfo) => {
  await mockWorkspace(page, { signedIn: false });
  await page.goto('/auth/signin');
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await capture(page, testInfo, 'sign-in');
});

test('shows a filled dashboard', async ({ page }, testInfo) => {
  await openWorkspace(page);
  const latestRuns = createRuns(8).map(({ providerType, repositoryId, repositoryName, repositoryOwner, ...run }) => ({
    ...run,
    awaitingApproval: false,
    provider: { displayName: 'Company', id: 'provider-1', providerType },
    repository: { id: repositoryId, name: repositoryName, owner: repositoryOwner, url: 'https://github.test/example' },
  }));
  const responses: Record<string, unknown> = {
    'dashboard/awaiting-approval': [],
    'dashboard/failures': [latestRuns[2]],
    'dashboard/latest-runs': latestRuns,
    'dashboard/summary': {
      awaitingApprovalCount: 1,
      completedCount: 312,
      medianDurationMs: 143_000,
      queuedCount: 1,
      runningCount: 2,
      securityAlerts: {
        code: 2,
        critical: 1,
        dependency: 5,
        high: 2,
        info: 0,
        low: 3,
        medium: 1,
        secret: 0,
        unknown: 0,
      },
      statuses: { cancelled: 9, failed: 21, skipped: 6, success: 276, unknown: 0 },
      successRate: 88.5,
      totalRunDurationMs: 91_400_000,
    },
    'dashboard/trend': Array.from({ length: 30 }, (_, index) => ({
      bucketStart: minutesAgo((29 - index) * 1_440),
      errorCount: [0, 1, 0, 2, 1, 0, 0][index % 7],
      successCount: 6 + ((index * 5) % 9),
    })),
    'issues/summary': { assigned: 6, open: 17, recentlyUpdated: 9, stale: 3 },
    'pull-requests/summary': { drafts: 2, failedWorkflows: 1, open: 8, workflowApprovalRequired: 1 },
  };
  for (const [path, json] of Object.entries(responses)) {
    await page.route(`**/api/v1/${path}**`, (route) => route.fulfill({ json }));
  }
  await page.goto('/');
  await expect(page.getByText(/^88[.,]5/)).toBeVisible();
  await capture(page, testInfo, 'dashboard');
});

test('shows workflow runs as a list and in groups', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await mockTable(page, 'workflow-runs', { rows: createRuns(48) });
  await page.goto('/workflow-runs');
  await expect(page.getByRole('row').filter({ hasText: 'Add an export for orders' }).first()).toBeVisible();
  await capture(page, testInfo, 'workflow-runs');

  await groupBy(page, 'Status');
  await group(page, 'Failed', 6).click();
  await expect(page.getByRole('row').filter({ hasText: 'example/billing' }).first()).toBeVisible();
  await capture(page, testInfo, 'tables');
});

test('shows pull requests grouped by repository', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.route('**/api/v1/pull-requests/summary', (route) =>
    route.fulfill({ json: { drafts: 2, failedWorkflows: 3, open: 12, workflowApprovalRequired: 1 } }),
  );
  await mockTable(page, 'pull-requests', {
    labels: { repositoryId: Object.fromEntries(repositories.map(({ id, name }) => [id, `example/${name}`])) },
    rows: createPullRequests(12),
  });
  await page.goto('/pull-requests');
  await groupBy(page, 'Repository');
  await group(page, 'example/shop', 3).click();
  await expect(page.getByText('#264')).toBeVisible();
  await capture(page, testInfo, 'pull-requests');
});

test('shows results of the search', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await mockTable(page, 'repositories', { rows: [{ ...repositories[0]!, enabled: true, id: 'repository-1' }] });
  const inShop = ({ repositoryName }: TableRow) => repositoryName === 'shop';
  const pullRequests = createPullRequests(16).filter(inShop);
  await mockTable(page, 'issues', { rows: pullRequests.slice(2) });
  await mockTable(page, 'pull-requests', { rows: pullRequests.slice(0, 2) });
  await mockTable(page, 'workflow-runs', { rows: createRuns(12).filter(inShop) });
  await page.goto('/workflow-runs');
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await page.getByPlaceholder('Enter a name, title, or #number').fill('shop');
  await expect(page.getByRole('option', { name: /Add an export for orders/ }).first()).toBeVisible();
  await capture(page, testInfo, 'search');
});

test('shows the inbox', async ({ page }, testInfo) => {
  await page.clock.install({ time: now });
  await mockLiveUpdates(page);
  const items = [
    createItem('item-264', { title: 'Add an export for orders' }),
    createItem('item-261', { kind: 'PULL_REQUEST', title: 'Fix the address form on phones' }),
    createItem('item-258', { title: 'Show delivery times in the cart' }),
  ];
  items[0]!.issue!.body = 'Accounting needs all orders of a month as a table.';
  items[0]!.excerpt = 'Accounting needs all orders of a month as a table.';
  items[1]!.excerpt = 'The field for the postal code was too narrow on small screens.';
  items[2]!.excerpt = 'Customers ask when their order arrives.';
  await mockInbox(page, items);
  await mockAdministrator(page);
  await page.route('**/api/v1/work-items/*/comments', (route) =>
    route.fulfill({ json: { comments: [], state: 'AVAILABLE', truncated: false } }),
  );
  await page.goto('/inbox/item-264');
  await expect(page.getByRole('button', { exact: true, name: 'Approve' })).toBeVisible();
  await capture(page, testInfo, 'inbox');
});

test('shows package updates', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.route('**/api/v1/package-updates/overview', (route) =>
    route.fulfill({
      json: {
        available: 8,
        inventories: repositories.map(({ id, name, owner }) => ({
          capturedAt: minutesAgo(570),
          repositoryId: id,
          repositoryName: name,
          repositoryOwner: owner,
        })),
        major: 3,
        managers: ['npm', 'docker'],
        repositories: 4,
        security: 1,
      },
    }),
  );
  const packages = [
    ['vite', '7.1.0', '7.1.2', 'PATCH'],
    ['typescript', '5.9.2', '6.0.3', 'MAJOR'],
    ['eslint', '9.34.0', '9.39.1', 'MINOR'],
    ['postgres', '16.4', '17.2', 'MAJOR'],
    ['prettier', '3.6.0', '3.6.2', 'PATCH'],
    ['vue', '3.5.18', '3.5.25', 'PATCH'],
    ['pinia', '2.3.1', '3.0.3', 'MAJOR'],
    ['zod', '4.0.1', '4.1.13', 'MINOR'],
  ];
  await mockTable(page, 'package-updates', {
    rows: createRows(8, (index) => {
      const [packageName, currentVersion, newVersion, updateType] = packages[index]!;
      return {
        activeRequestId: null,
        activeRequestState: null,
        createdAt: minutesAgo(570),
        currentVersion,
        fixesSecurityAlert: index === 0,
        id: `update-${index}`,
        manager: packageName === 'postgres' ? 'docker' : 'npm',
        manifest: packageName === 'postgres' ? 'compose.yml' : 'package.json',
        newVersion,
        packageName,
        updateType,
      };
    }),
  });
  await page.goto('/updates');
  await expect(page.getByText('typescript')).toBeVisible();
  await capture(page, testInfo, 'package-updates');
});

test('shows security alerts', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.route('**/api/v1/security-alerts/summary', (route) =>
    route.fulfill({
      json: {
        open: { CODE: 2, DEPENDENCY: 5, SECRET: 0 },
        severity: { CRITICAL: 1, HIGH: 2, INFO: 0, LOW: 1, MEDIUM: 1, UNKNOWN: 0 },
        unavailableRepositories: 0,
      },
    }),
  );
  const severities = ['CRITICAL', 'HIGH', 'HIGH', 'MEDIUM', 'LOW'];
  await mockTable(page, 'security-alerts', {
    // Forgejo does not provide alerts.
    rows: createRows(5, (index) => ({
      ...(index % 4 === 3 ? { providerType: 'GITHUB', repositoryId: 'repository-1', repositoryName: 'shop' } : {}),
      ecosystem: 'npm',
      fixedVersion: `2.${index}.1`,
      id: `alert-${index}`,
      identifiers: [],
      kind: 'DEPENDENCY',
      manifest: 'pnpm-lock.yaml',
      packageName: `example-package-${index + 1}`,
      providerUpdatedAt: minutesAgo(index * 700 + 40),
      providerUrl: 'https://github.test/example/security',
      scanner: 'Dependabot',
      severity: severities[index],
      state: 'OPEN',
      title: ['Path traversal', 'Denial of service', 'Cross-site scripting', 'Open redirect', 'Weak default'][index],
    })),
  });
  await page.goto('/alerts/dependencies');
  await expect(page.getByText('example-package-1')).toBeVisible();
  await capture(page, testInfo, 'alerts');
});

test('shows repositories', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.route('**/api/v1/repositories/webhook-configurations', (route) =>
    route.fulfill({
      json: repositories.map(({ id, providerType }, index) => ({
        callbackUrl: `https://ezrepo.example.com/api/webhooks/github/${id}`,
        configured: index !== 3,
        lastDeliveryAt: minutesAgo(12),
        providerType,
        repositoryId: id,
      })),
    }),
  );
  await mockTable(page, 'repositories', {
    rows: repositories.map((repository, index) => ({
      ...repository,
      enabled: index !== 3,
      lastSyncAt: minutesAgo(index * 9 + 4),
      members: members.slice(0, 3 - (index % 3)),
      providerAccountId: 'provider-1',
      updatesEnabled: false,
      url: `https://github.test/example/${repository.name}`,
      workflowRunCount: [184, 96, 57, 12][index],
      workflowRunRetentionDays: index === 2 ? 30 : null,
    })),
  });
  await page.goto('/repositories');
  await expect(page.getByRole('link', { name: 'shop' })).toBeVisible();
  await capture(page, testInfo, 'repositories');
});

test('shows synchronization jobs', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.route('**/api/v1/jobs/repository-sync/summary', (route) =>
    route.fulfill({ json: { failed: 1, idle: 2, pending: 0, running: 1, total: 4, warning: 0 } }),
  );
  await mockTable(page, 'jobs/repository-sync', {
    rows: createRows(4, (index) => ({
      attempt: index === 1 ? 3 : 1,
      id: `job-${index}`,
      lastError: index === 1 ? 'Provider request failed with status 401.' : null,
      progressCurrent: index === 0 ? 7 : null,
      progressPhase: index === 0 ? 'PROCESSING_WORKFLOWS' : null,
      progressTotal: index === 0 ? 12 : null,
      providerName: ['Company GitHub', 'Company GitHub', 'GitLab', 'Forgejo'][index],
      requestedAt: minutesAgo(index * 9 + 1),
      runAfter: minutesAgo(index * 9 + 1),
      scopes: ['WORKFLOWS', 'ISSUES', 'PULL_REQUESTS'],
      startedAt: minutesAgo(index * 9 + 1),
      status: ['RUNNING', 'FAILED', 'IDLE', 'IDLE'][index],
      warningKinds: [],
    })),
  });
  await page.goto('/jobs');
  await expect(page.getByText('Processing workflows: 7/12')).toBeVisible();
  await capture(page, testInfo, 'jobs');
});

test('shows notification channels', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.route('**/api/v1/browser-push', (route) =>
    route.fulfill({ json: { available: true, endpointHashes: [], publicKey: 'invented', subscriptionCount: 1 } }),
  );
  const channel = {
    browserRecipients: [],
    canManage: true,
    createdAt: minutesAgo(9_000),
    enabled: true,
    requiresReconfiguration: false,
    updatedAt: minutesAgo(3_000),
    urgentSeverity: 'HIGH',
  };
  const subscribe = (...events: string[]) =>
    events.map((eventType) => ({ eventType, repositoryIds: [], workflowPatterns: [] }));
  await mockTable(page, 'notification-channels/query', {
    rows: [
      {
        ...channel,
        deliveryMode: 'IMMEDIATE',
        eventSubscriptions: subscribe('WORKFLOW_RUN_FAILED', 'WORKFLOW_RUN_RECOVERED'),
        id: 'channel-1',
        name: 'Team chat',
        type: 'DISCORD',
        urlScheme: 'discord',
      },
      {
        ...channel,
        deliveryMode: 'DAILY',
        eventSubscriptions: subscribe('PULL_REQUEST_OPENED', 'ISSUE_OPENED'),
        id: 'channel-2',
        name: 'Daily summary',
        type: 'EMAIL',
        urlScheme: 'mailtos',
      },
    ],
  });
  await page.goto('/notifications');
  await expect(page.getByText('Team chat')).toBeVisible();
  await capture(page, testInfo, 'notifications');
});

test('shows provider accounts', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await mockTable(page, 'provider-accounts', {
    rows: [
      ['Company GitHub', 'GITHUB', null],
      ['GitLab', 'GITLAB', 'https://gitlab.example.com'],
      ['Forgejo', 'FORGEJO', 'https://forgejo.example.com'],
    ].map(([displayName, providerType, baseUrl], index) => ({
      baseUrl,
      displayName,
      enabled: true,
      id: `provider-${index + 1}`,
      lastSyncAt: minutesAgo(index * 9 + 4),
      providerType,
    })),
  });
  await page.goto('/admin/providers');
  await expect(page.getByText('Company GitHub')).toBeVisible();
  await capture(page, testInfo, 'provider-accounts');
});

test('shows personal settings', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await page.goto('/admin/settings');
  await expect(page.getByLabel('First name')).toHaveValue('Mara');
  await capture(page, testInfo, 'settings');
});

test('shows the help with all guides', async ({ page }, testInfo) => {
  await openWorkspace(page);
  await mockGuides(page, {
    states: [
      { key: 'dashboard', status: 'COMPLETED', version: 1 },
      { key: 'inbox', status: 'COMPLETED', version: 1 },
      { key: 'workflow-runs', status: 'SKIPPED', version: 1 },
    ],
  });
  await page.goto('/admin/settings');
  await page.getByRole('button', { exact: true, name: 'Help' }).click();
  await expect(page.locator('[data-guide-entry="dashboard"]')).toContainText('Finished');
  await capture(page, testInfo, 'help');
});
