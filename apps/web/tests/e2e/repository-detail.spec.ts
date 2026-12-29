import { expect, test, type Page } from '@playwright/test';

import { mockWorkspace } from './workspace.fixture';

const emptyPage = {
  items: [],
  meta: { hasNextPage: false, hasPrevPage: false, itemCount: 0, page: 1, pageCount: 0, perPage: 5 },
};

const repository = {
  aiTimeLimitMinutes: 30,
  codingProjectKey: null,
  enabled: true,
  id: 'repository-1',
  issueRetentionDays: 14,
  labelsEnabledAt: null,
  mergesEnabledAt: null,
  lastSyncAt: '2020-01-01T00:00:00.000Z',
  members: [],
  name: 'ezrepo',
  owner: 'twaelde',
  providerAccountId: 'provider-1',
  providerRepositoryId: '42',
  pullRequestRetentionDays: null,
  syncIntervalSeconds: 1_800,
  syncState: {
    attempt: 2,
    lastError: 'Provider rate limit reached.',
    progressCurrent: 2,
    progressPhase: 'SYNCING_ISSUES',
    progressTotal: 3,
    requestedAt: '2026-09-29T08:00:00.000Z',
    scopes: ['WORKFLOWS', 'ISSUES', 'PULL_REQUESTS'],
    startedAt: '2026-09-29T08:01:00.000Z',
    status: 'RUNNING',
  },
  url: 'https://github.com/tobiaswaelde/ezrepo',
  workflowRunCount: 12,
  workflowRunRetentionDays: 30,
};

/** Mock the authenticated viewer shell and sidebar counters. */
async function mockViewerShell(page: Page, role: 'SYSTEM_ADMIN' | 'VIEWER' = 'VIEWER'): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { id: 'viewer-1', role, username: 'viewer' } }),
  );
  await page.route(/\/api\/v1\/settings$/, (route) =>
    route.fulfill({
      json: {
        dateTimeFormat: 'LOCALE_MEDIUM',
        issueRetentionDays: 90,
        pullRequestRetentionDays: 90,
        workflowRunRetentionDays: 90,
      },
    }),
  );
  await page.route('**/api/v1/dashboard/awaiting-approval', (route) => route.fulfill({ json: [] }));
  await page.route(/\/api\/v1\/workflow-runs\/needs-attention(?:\?.*)?$/, (route) =>
    route.fulfill({ json: emptyPage }),
  );
}

test('shows repository freshness, activity, provider links, and a partial section error', async ({
  page,
}, testInfo) => {
  await mockViewerShell(page);
  let releaseRepository: (() => void) | undefined;
  const repositoryResponse = new Promise<void>((resolve) => {
    releaseRepository = resolve;
  });
  await page.route('**/api/v1/repositories/repository-1', async (route) => {
    await repositoryResponse;
    await route.fulfill({ json: repository });
  });
  await page.route(/\/api\/v1\/workflow-runs\?.*$/, (route) =>
    route.fulfill({
      json: {
        ...emptyPage,
        items: [
          {
            completedAt: '2026-09-29T08:05:00.000Z',
            displayTitle: 'Build main',
            id: 'run-1',
            providerCreatedAt: '2026-09-29T08:00:00.000Z',
            status: 'SUCCESS',
            url: 'https://github.com/tobiaswaelde/ezrepo/actions/runs/1',
            workflowName: 'Build',
          },
        ],
      },
    }),
  );
  await page.route(/\/api\/v1\/issues\?.*$/, (route) => route.fulfill({ status: 500 }));
  await page.route(/\/api\/v1\/pull-requests\?.*$/, (route) =>
    route.fulfill({
      json: {
        ...emptyPage,
        items: [
          {
            id: 'pull-request-1',
            number: '17',
            providerUpdatedAt: '2026-09-29T08:04:00.000Z',
            state: 'OPEN',
            title: 'Improve repository details',
            url: 'https://github.com/tobiaswaelde/ezrepo/pull/17',
          },
        ],
      },
    }),
  );

  await page.goto('/repositories/repository-1');
  await expect(page.locator('.animate-pulse').first()).toBeVisible();
  releaseRepository?.();

  await expect(page).toHaveTitle('twaelde/ezrepo · ezRepo');
  await expect(page.getByText('Repository data is stale')).toBeVisible();
  await expect(
    page.getByText('The provider rate limit was reached. Synchronization will resume automatically.'),
  ).toBeVisible();
  await expect(page.getByText('Active synchronization: Workflows, Issues, Pull requests')).toBeVisible();
  await expect(page.getByText('Build main')).toBeVisible();
  await expect(page.getByText('Improve repository details')).toBeVisible();
  await expect(page.getByText('Could not load: Issues', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open in provider' }).first()).toHaveAttribute('href', repository.url);
  await expect(page.getByRole('heading', { name: 'Repository settings' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('repository-detail-desktop.png'), fullPage: true });
  await page.setViewportSize({ height: 844, width: 390 });
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth))
    .toBe(true);
  await page.screenshot({ path: testInfo.outputPath('repository-detail-narrow.png'), fullPage: true });
});

test('shows never-synchronized and empty states', async ({ page }) => {
  await mockViewerShell(page);
  await page.route('**/api/v1/repositories/repository-1', (route) =>
    route.fulfill({
      json: {
        ...repository,
        lastSyncAt: null,
        syncState: { ...repository.syncState, lastError: null, status: 'IDLE' },
      },
    }),
  );
  await page.route(/\/api\/v1\/(?:workflow-runs|issues|pull-requests|security-alerts)\?.*$/, (route) =>
    route.fulfill({ json: emptyPage }),
  );

  await page.goto('/repositories/repository-1');

  await expect(page.getByText('This repository has never been synchronized.')).toBeVisible();
  await expect(page.getByText(/No .* found for this repository\./)).toHaveCount(3);
});

test('updates repository-specific retention overrides', async ({ page }, testInfo) => {
  await mockViewerShell(page, 'SYSTEM_ADMIN');
  let releaseUpdate: (() => void) | undefined;
  const updateGate = new Promise<void>((resolve) => {
    releaseUpdate = resolve;
  });
  await page.route('**/api/v1/repositories/repository-1', async (route) => {
    if (route.request().method() === 'PATCH') {
      expect(route.request().postDataJSON()).toEqual({
        enabled: true,
        issueRetentionDays: 21,
        pullRequestRetentionDays: 45,
        workflowRunRetentionDays: null,
      });
      await updateGate;
    }
    await route.fulfill({ json: repository });
  });
  await page.route(/\/api\/v1\/(?:workflow-runs|issues|pull-requests|security-alerts)\?.*$/, (route) =>
    route.fulfill({ json: emptyPage }),
  );

  await page.goto('/repositories/repository-1/settings');
  await expect(page.getByRole('heading', { name: 'Repository settings' })).toBeVisible();
  await expect(page.getByRole('spinbutton', { name: 'Workflow-run retention (days)' })).toHaveValue('30');
  await expect(page.getByRole('spinbutton', { name: 'Closed issue retention (days)' })).toHaveValue('14');
  await expect(page.getByRole('spinbutton', { name: 'Closed pull request retention (days)' })).toHaveValue('');

  await page.getByRole('spinbutton', { name: 'Workflow-run retention (days)' }).fill('');
  await page.getByRole('spinbutton', { name: 'Closed issue retention (days)' }).fill('21');
  await page.getByRole('spinbutton', { name: 'Closed pull request retention (days)' }).fill('45');
  const saveButton = page.getByRole('button', { name: 'Save' });
  await saveButton.click();
  await expect(saveButton).toBeDisabled();
  await page.screenshot({ path: testInfo.outputPath('repository-retention-saving.png'), fullPage: true });
  releaseUpdate?.();
  await expect(saveButton).toBeEnabled();
});

test('turns on package updates and names the remaining obstacle', async ({ page }, testInfo) => {
  const changes: unknown[] = [];
  await mockViewerShell(page, 'SYSTEM_ADMIN');
  await page.route('**/api/v1/repositories/repository-1', async (route) => {
    if (route.request().method() === 'PATCH') changes.push(route.request().postDataJSON());
    await route.fulfill({ json: { ...repository, updatesEnabled: false } });
  });
  await page.route('**/api/v1/update-requests/repositories', (route) =>
    route.fulfill({
      json: [
        {
          blocker: 'NO_RUNNER',
          canManage: true,
          repositoryId: 'repository-1',
          repositoryName: 'ezrepo',
          repositoryOwner: 'tobiaswaelde',
          runnerLastSeenAt: null,
        },
      ],
    }),
  );
  await page.route(/\/api\/v1\/(?:workflow-runs|issues|pull-requests|security-alerts)\?.*$/, (route) =>
    route.fulfill({ json: emptyPage }),
  );
  await page.goto('/repositories/repository-1/automation');

  const setting = page.getByRole('switch', { name: 'Allow updates for this repository' });
  await expect(setting).not.toBeChecked();
  await setting.click();

  await expect(setting).toBeChecked();
  await expect(page.getByText('No runner is assigned.')).toBeVisible();

  const save = page.getByRole('button', { name: 'Save AI settings' });
  await page.getByLabel('Coding project').fill('../ezrepo');
  await expect(page.getByText(/Use letters, digits/)).toBeVisible();
  await expect(save).toBeDisabled();
  await page.getByLabel('Coding project').fill('ezrepo');
  await page.screenshot({ fullPage: true, path: testInfo.outputPath('repository-updates.png') });
  await save.click();
  await expect(save).toBeDisabled();
  expect(changes).toEqual([{ updatesEnabled: true }, { aiTimeLimitMinutes: 30, codingProjectKey: 'ezrepo' }]);
});

test('turns on status labels and keeps the switch off after an error', async ({ page }, testInfo) => {
  const changes: unknown[] = [];
  await mockViewerShell(page, 'SYSTEM_ADMIN');
  await page.route('**/api/v1/repositories/repository-1', async (route) => {
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: repository });
    changes.push(route.request().postDataJSON());
    if (changes.length === 1) return route.fulfill({ status: 500 });
    return route.fulfill({ json: { ...repository, labelsEnabledAt: '2026-12-29T08:00:00.000Z' } });
  });
  await page.goto('/repositories/repository-1/automation');
  const labels = page.getByRole('switch', { name: 'Show the status as a label' });
  await expect(labels).not.toBeChecked();
  await labels.click();
  await expect(page.getByText('The setting could not be saved.')).toBeVisible();
  await expect(labels).not.toBeChecked();
  await labels.click();
  await expect(labels).toBeChecked();
  await expect(page.getByText('The setting could not be saved.')).toHaveCount(0);
  expect(changes).toEqual([{ labelsEnabled: true }, { labelsEnabled: true }]);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ height: 900, width });
    await labels.scrollIntoViewIfNeeded();
    await page.screenshot({ path: testInfo.outputPath(`automation-${width}.png`) });
  }
});

test('turns on merges of approved pull requests', async ({ page }, testInfo) => {
  const changes: unknown[] = [];
  await mockViewerShell(page, 'SYSTEM_ADMIN');
  await page.context().addCookies([{ name: 'ezrepo-locale', url: 'http://127.0.0.1:3000', value: 'de' }]);
  await page.route('**/api/v1/repositories/repository-1', (route) => {
    if (route.request().method() !== 'PATCH') return route.fulfill({ json: repository });
    changes.push(route.request().postDataJSON());
    return route.fulfill({ json: { ...repository, mergesEnabledAt: '2026-12-29T08:00:00.000Z' } });
  });
  await page.goto('/repositories/repository-1/automation');
  const merges = page.getByRole('switch', { name: 'Freigegebene Pull Requests mergen' });
  await merges.click();
  await expect(merges).toBeChecked();
  await expect(page.getByRole('switch', { name: 'Status als Label anzeigen' })).not.toBeChecked();
  expect(changes).toEqual([{ mergesEnabled: true }]);
  for (const width of [360, 768, 1440]) {
    await page.setViewportSize({ height: 900, width });
    await merges.scrollIntoViewIfNeeded();
    await expect(merges).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath(`merges-${width}.png`) });
  }
});

test('shows the permission error without loading repository activity', async ({ page }) => {
  await mockViewerShell(page);
  let activityRequests = 0;
  await page.route('**/api/v1/repositories/repository-1', (route) => route.fulfill({ status: 404 }));
  await page.route(/\/api\/v1\/(?:workflow-runs|issues|pull-requests)\?.*$/, (route) => {
    activityRequests += 1;
    return route.fulfill({ json: emptyPage });
  });

  await page.goto('/repositories/repository-1');

  await expect(page.getByText('This repository was not found or is not available to you.')).toBeVisible();
  expect(activityRequests).toBe(0);
});

test('separates the overview from the settings with tabs', async ({ page }, testInfo) => {
  await mockWorkspace(page);
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).pathname));
  await page.goto('/repositories/repository-1');

  const tabs = page.locator('[data-guide="repository-tabs"]');
  await expect(tabs.getByRole('link')).toHaveText([
    'Overview',
    'General',
    'Webhook',
    'Updates and automation',
    'Members',
  ]);
  await expect(page.getByRole('heading', { name: 'Synchronization' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Repository settings' })).toHaveCount(0);
  expect(requests.filter((path) => path.endsWith('/webhook-configurations'))).toEqual([]);

  for (const [tab, path, headings] of [
    ['General', 'settings', ['Repository settings', 'Workflow filters']],
    ['Webhook', 'webhook', ['Repository webhook']],
    ['Updates and automation', 'automation', ['Package updates', 'Automation']],
    ['Members', 'members', ['Members']],
  ] as const) {
    await tabs.getByRole('link', { name: tab }).click();
    await expect(page).toHaveURL(`/repositories/repository-1/${path}`);
    await expect(tabs.locator('[aria-current="page"]')).toHaveText(tab);
    for (const name of headings) await expect(page.getByRole('heading', { exact: true, name })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Synchronization' })).toHaveCount(0);
    for (const width of [390, 1440]) {
      await page.setViewportSize({ height: 900, width });
      await page.screenshot({ animations: 'disabled', path: testInfo.outputPath(`${path}-${width}.png`) });
    }
  }
  // The tabs share the repository instead of loading it again.
  expect(requests.filter((path) => path.endsWith('/v1/repositories/repository-1'))).toHaveLength(1);
});

test('asks before it leaves a tab with unsaved changes', async ({ page }) => {
  await mockWorkspace(page);
  await page.goto('/repositories/repository-1/settings');
  const retention = page.getByRole('spinbutton', { name: 'Workflow-run retention (days)' });
  await retention.fill('45');

  page.once('dialog', (dialog) => void dialog.dismiss());
  await page.locator('[data-guide="repository-tabs"]').getByRole('link', { name: 'Members' }).click();
  await expect(page).toHaveURL('/repositories/repository-1/settings');
  await expect(retention).toHaveValue('45');

  page.once('dialog', (dialog) => void dialog.accept());
  await page.locator('[data-guide="repository-tabs"]').getByRole('link', { name: 'Members' }).click();
  await expect(page).toHaveURL('/repositories/repository-1/members');
});

for (const role of ['MANAGER', 'VIEWER'] as const) {
  test(`keeps the settings of a repository away from a ${role}`, async ({ page }) => {
    await mockWorkspace(page, { role });
    await page.goto('/repositories/repository-1');
    await expect(page.getByRole('heading', { name: 'Synchronization' })).toBeVisible();
    await expect(page.locator('[data-guide="repository-tabs"]')).toHaveCount(0);
    for (const tab of ['automation', 'members', 'settings', 'webhook']) {
      await page.goto(`/repositories/repository-1/${tab}`);
      await expect(page).toHaveURL('/');
    }
  });
}
