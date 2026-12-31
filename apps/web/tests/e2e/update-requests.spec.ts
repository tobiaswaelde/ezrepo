import { expect, test, type Page } from '@playwright/test';

const headSha = '9f2c0b7f4c1d4e6a8b0c2d4e6f8a0b1c2d3e4f50';
const repository = { repositoryId: 'repository-1', repositoryName: 'ezrepo', repositoryOwner: 'tobiaswaelde' };
const status = { ...repository, blocker: null, canManage: true, runnerLastSeenAt: '2026-12-27T01:00:00.000Z' };

/** Build one available package update. */
function createUpdate(id: string, packageName: string, updateType: string, activeRequestId: string | null = null) {
  return {
    ...repository,
    activeRequestId,
    activeRequestState: activeRequestId && 'QUEUED',
    createdAt: '2026-12-27T01:00:00.000Z',
    currentVersion: '1.0.0',
    fixesSecurityAlert: false,
    id,
    manager: 'npm',
    manifest: 'package.json',
    newVersion: updateType === 'MAJOR' ? '2.0.0' : '1.0.1',
    packageName,
    updateType,
  };
}

/** Build one update request with its history. */
function createRequest(overrides: object = {}) {
  return {
    ...repository,
    aiRepairBlocker: null,
    aiTimeLimitMinutes: 30,
    canManage: true,
    cancelReason: null,
    createdAt: '2026-12-27T01:00:00.000Z',
    decisions: [
      { createdAt: '2026-12-27T01:00:00.000Z', headSha: null, id: 'decision-1', kind: 'APPLY', username: 'tobi' },
    ],
    failureUrl: null,
    finishedAt: null,
    headSha: null,
    id: 'request-1',
    items: [
      {
        fromVersion: '1.0.0',
        id: 'item-1',
        manager: 'npm',
        manifest: 'package.json',
        packageName: 'vite',
        toVersion: '1.0.1',
        updateType: 'PATCH',
      },
    ],
    jobs: [createJob('APPLY', 'AVAILABLE', { finishedAt: null, startedAt: null })],
    pullRequestNumber: null,
    pullRequestUrl: null,
    runnerLastSeenAt: '2026-12-26T01:00:00.000Z',
    state: 'QUEUED',
    stateChangedAt: '2026-12-27T01:00:00.000Z',
    updateType: 'PATCH',
    ...overrides,
  };
}

/** Build one step of the runner. */
function createJob(kind: string, jobStatus: string, overrides: object = {}) {
  return {
    attempt: 1,
    createdAt: '2026-12-27T01:01:00.000Z',
    errorCode: null,
    finishedAt: '2026-12-27T01:03:00.000Z',
    id: `job-${kind}-${jobStatus}`,
    kind,
    repairRule: null,
    startedAt: '2026-12-27T01:02:00.000Z',
    status: jobStatus,
    ...overrides,
  };
}

/** Mock the authenticated shell and the update API. */
async function mockShell(
  page: Page,
  options: { recent?: object[]; repositories?: object[]; role?: string; updates?: object[] } = {},
): Promise<void> {
  const createPage = (items: object[]) => ({
    items,
    meta: { hasNextPage: false, hasPrevPage: false, itemCount: items.length, page: 1, pageCount: 1, perPage: 25 },
  });
  const updates = options.updates ?? [];
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { id: 'user', role: options.role ?? 'MANAGER', username: 'tobi' } }),
  );
  await page.route('**/api/v1/settings', (route) =>
    route.fulfill({ json: { dateTimeFormat: 'LOCALE_MEDIUM', workflowRunRetentionDays: 90 } }),
  );
  await page.route('**/api/v1/dashboard/awaiting-approval', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/workflow-runs/needs-attention**', (route) => route.fulfill({ json: createPage([]) }));
  await page.route('**/api/v1/version/latest', (route) => route.fulfill({ json: { latest: null } }));
  await page.route('**/api/v1/package-updates/overview', (route) =>
    route.fulfill({
      json: {
        available: updates.length,
        inventories: [{ ...repository, capturedAt: '2026-12-27T01:00:00.000Z', outdated: false }],
        major: 1,
        managers: ['npm'],
        security: null,
      },
    }),
  );
  await page.route(/\/api\/v1\/package-updates(?:\?.*)?$/, (route) => {
    const bundle = new URL(route.request().url()).searchParams.get('where')?.includes('"in":["MINOR","PATCH"]');
    const items = bundle
      ? updates.filter((update) => (update as { updateType: string }).updateType !== 'MAJOR')
      : updates;
    return route.fulfill({ json: createPage(items) });
  });
  await page.route('**/api/v1/update-requests/repositories', (route) =>
    route.fulfill({ json: options.repositories ?? [status] }),
  );
  await page.route(/\/api\/v1\/update-requests\?/, (route) =>
    route.fulfill({ json: createPage(options.recent ?? []) }),
  );
}

/** Serve one request from its detail route. */
async function mockRequest(page: Page, request: () => object): Promise<void> {
  await page.route('**/api/v1/update-requests/request-1', (route) => route.fulfill({ json: request() }));
}

test('approves a selected bundle and stays in the table', async ({ page }, testInfo) => {
  let approved: unknown;
  const vite = createUpdate('update-1', 'vite', 'PATCH');
  await mockShell(page, {
    updates: [
      vite,
      createUpdate('update-2', 'vitest', 'MINOR'),
      createUpdate('update-3', 'nuxt', 'MAJOR'),
      createUpdate('update-4', 'eslint', 'PATCH', 'request-9'),
    ],
  });
  await page.route(/\/api\/v1\/update-requests$/, (route) => {
    approved = route.request().postDataJSON();
    Object.assign(vite, { activeRequestId: 'request-1', activeRequestState: 'QUEUED' });
    return route.fulfill({ json: createRequest(), status: 201 });
  });
  await mockRequest(page, () => createRequest());
  await page.goto('/updates');

  await expect(
    page.getByRole('row', { name: /eslint/ }).getByRole('link', { name: 'Waiting for the runner' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Approve patch and minor updates' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('checkbox', { name: 'vite', exact: true })).toBeChecked();
  await expect(dialog.getByText('nuxt')).toHaveCount(0);
  await expect(dialog.getByText('eslint')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Approve 2 updates' })).toBeEnabled();
  await page.screenshot({ path: testInfo.outputPath('approval-bundle.png') });
  await dialog.getByRole('checkbox', { name: 'vitest' }).click();
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click();

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/updates$/);
  await expect(page.getByText('Approved updates: 1', { exact: true })).toBeVisible();
  expect(approved).toEqual({ packageUpdateIds: ['update-1'] });
  await page.getByRole('row', { name: /vite/ }).getByRole('link', { name: 'Waiting for the runner' }).click();
  await expect(page.getByRole('heading', { name: 'vite 1.0.0 → 1.0.1' })).toBeVisible();
  await expect(page.getByText('Waiting for the runner')).toBeVisible();
  await expect(page.getByText(/Last runner contact: .*2026/)).toBeVisible();
});

test('approves a major update individually and explains the second confirmation', async ({ page }) => {
  await mockShell(page, { updates: [createUpdate('update-3', 'nuxt', 'MAJOR')] });
  await page.route(/\/api\/v1\/update-requests$/, (route) => route.fulfill({ json: {}, status: 409 }));
  await page.goto('/updates');

  await page.getByRole('button', { name: 'Approve nuxt 2.0.0' }).click();
  const dialog = page.getByRole('dialog', { name: 'Approve updates' });
  await expect(dialog.getByText(/you confirm the merge again/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Approve' }).click();
  await expect(dialog.getByText('These updates could not be approved.', { exact: false })).toBeVisible();
});

const otherRepository = { repositoryId: 'repository-2', repositoryName: 'website', repositoryOwner: 'tobiaswaelde' };

test('approves updates of several repositories and offers failed ones again', async ({ page }, testInfo) => {
  const updates = [
    createUpdate('update-1', 'vite', 'PATCH'),
    { ...createUpdate('update-2', 'vite', 'MAJOR'), newVersion: '3.0.0' },
    createUpdate('update-3', 'nuxt', 'MAJOR'),
    { ...createUpdate('update-4', 'vitest', 'MINOR'), ...otherRepository },
    { ...createUpdate('update-5', 'eslint', 'PATCH'), repositoryId: 'repository-3', repositoryName: 'read-only' },
    createUpdate('update-6', 'pinia', 'PATCH', 'request-9'),
  ];
  await mockShell(page, { repositories: [status, { ...status, ...otherRepository }], updates });
  const requests: string[][] = [];
  let available = false;
  await page.route(/\/api\/v1\/update-requests$/, (route) => {
    const { packageUpdateIds: ids } = route.request().postDataJSON() as { packageUpdateIds: string[] };
    requests.push(ids);
    if (ids.includes('update-4') && !available) return route.fulfill({ json: {}, status: 409 });
    for (const update of updates)
      if (ids.includes(update.id))
        Object.assign(update, { activeRequestId: 'request-1', activeRequestState: 'QUEUED' });
    // The API approved the major update, but its answer got lost.
    return ids.includes('update-3') ? route.abort() : route.fulfill({ json: createRequest(), status: 201 });
  });
  await page.goto('/updates');

  const all = page.getByRole('checkbox', { name: 'Select all shown updates' });
  const rows = page.getByRole('checkbox', { name: /^Select (?!all)/ });
  await expect(rows).toHaveCount(4);
  await all.click();
  await expect(page.getByRole('checkbox', { name: 'Select vite 1.0.1' })).toBeChecked();
  await expect(page.getByRole('checkbox', { name: 'Select vite 3.0.0' })).not.toBeChecked();
  await expect(all).toBeChecked();
  const bar = page.getByRole('region', { name: 'Selection' });
  await expect(bar).toContainText('3 selected');
  await page.getByRole('checkbox', { name: 'Select vite 3.0.0' }).click();
  await expect(page.getByRole('checkbox', { name: 'Select vite 1.0.1' })).not.toBeChecked();
  await expect(bar).toContainText('3 selected');
  await page.getByRole('checkbox', { name: 'Select vite 1.0.1' }).click();

  await bar.getByRole('button', { name: 'Approve selection' }).click();
  const dialog = page.getByRole('dialog', { name: 'Approve updates' });
  const planned = dialog.getByRole('list', { name: 'Planned pull requests' }).locator('> li');
  await expect(planned).toHaveText([
    /tobiaswaelde\/website.*vitest/s,
    /tobiaswaelde\/ezrepo.*vite.*1\.0\.0 → 1\.0\.1/s,
    /tobiaswaelde\/ezrepo.*you confirm the merge again.*nuxt/s,
  ]);
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('approval-plan.png') });
  await dialog.getByRole('button', { name: 'Approve 3 updates' }).click();

  await expect(dialog.getByText('These updates could not be approved.', { exact: false })).toBeVisible();
  await expect(planned).toHaveText([/website.*vitest/s]);
  expect(requests).toEqual([['update-4'], ['update-1'], ['update-3']]);
  await dialog.getByRole('button', { name: 'Close' }).last().click();
  await expect(bar).toContainText('1 selected');
  await expect(page.getByRole('link', { name: 'Waiting for the runner' })).toHaveCount(3);

  available = true;
  await bar.getByRole('button', { name: 'Approve selection' }).click();
  await expect(dialog.getByText('These updates could not be approved.', { exact: false })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect(bar).toHaveCount(0);
  await expect(page).toHaveURL(/\/updates$/);
  expect(requests.slice(3)).toEqual([['update-4']]);
});

test('keeps the selection when the page changes', async ({ page }) => {
  await mockShell(page);
  await page.route(/\/api\/v1\/package-updates(?:\?.*)?$/, (route) => {
    const current = Number(new URL(route.request().url()).searchParams.get('page') ?? 1);
    const update =
      current === 1 ? createUpdate('update-1', 'vite', 'PATCH') : createUpdate('update-2', 'nuxt', 'PATCH');
    return route.fulfill({
      json: {
        items: [update],
        meta: {
          hasNextPage: current === 1,
          hasPrevPage: current > 1,
          itemCount: 26,
          page: current,
          pageCount: 2,
          perPage: 25,
        },
      },
    });
  });
  await page.goto('/updates');
  await page.getByRole('checkbox', { name: 'Select vite 1.0.1' }).click();
  await page.getByRole('button', { name: 'Page 2' }).click();
  await page.getByRole('checkbox', { name: 'Select nuxt 1.0.1' }).click();
  const bar = page.getByRole('region', { name: 'Selection' });
  await expect(bar).toContainText('2 selected');
  await page.getByRole('button', { name: 'Page 1' }).click();
  await expect(page.getByRole('checkbox', { name: 'Select vite 1.0.1' })).toBeChecked();
  await bar.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.getByRole('checkbox', { name: 'Select vite 1.0.1' })).not.toBeChecked();
  await expect(bar).toHaveCount(0);
});

test('follows the progress and keeps the selection', async ({ page }) => {
  const running = createUpdate('update-1', 'vite', 'PATCH', 'request-1');
  await mockShell(page, { updates: [running, createUpdate('update-2', 'nuxt', 'PATCH')] });
  let loads = 0;
  page.on('request', (request) => {
    if (/\/package-updates\?/.test(request.url())) loads += 1;
  });
  await page.clock.install();
  await page.goto('/updates');
  const row = page.getByRole('row', { name: /vite/ });
  await expect(row.getByRole('link', { name: 'Waiting for the runner' })).toHaveAttribute('href', '/updates/request-1');
  await page.getByRole('checkbox', { name: 'Select nuxt 1.0.1' }).click();

  running.activeRequestState = 'CHECKING';
  await page.clock.runFor(15_000);
  await expect(row.getByRole('link', { name: 'Checks running' })).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Select nuxt 1.0.1' })).toBeChecked();

  /** Report the page as visible or hidden, because tests cannot move it to the background. */
  const setVisibility = (value: string) =>
    page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: state });
      document.dispatchEvent(new Event('visibilitychange'));
    }, value);
  await setVisibility('hidden');
  const loadsInBackground = loads;
  await page.clock.runFor(60_000);
  expect(loads).toBe(loadsInBackground);

  Object.assign(running, { activeRequestId: null, activeRequestState: null });
  await setVisibility('visible');
  await page.clock.runFor(15_000);
  await expect(page.getByRole('button', { name: 'Approve vite 1.0.1' })).toBeVisible();
  const loadsAfterEnd = loads;
  await page.clock.runFor(60_000);
  expect(loads).toBe(loadsAfterEnd);
});

test('confirms the merge of the displayed commit', async ({ page }, testInfo) => {
  let request = createRequest({
    headSha,
    jobs: [
      createJob('APPLY', 'SUCCEEDED'),
      createJob('REPAIR', 'SUCCEEDED', { createdAt: '2026-12-27T01:10:00.000Z', repairRule: 'regenerate-lockfile' }),
    ],
    pullRequestNumber: '254',
    pullRequestUrl: 'https://github.com/tobiaswaelde/ezrepo/pull/254',
    state: 'AWAITING_MERGE',
    updateType: 'MAJOR',
  });
  let confirmed: unknown;
  await mockShell(page);
  await mockRequest(page, () => request);
  await page.route('**/api/v1/update-requests/request-1/merge', (route) => {
    confirmed = route.request().postDataJSON();
    request = { ...request, state: 'MERGING' };
    return route.fulfill({ json: request });
  });
  await page.goto('/updates/request-1');

  await expect(page.getByRole('link', { name: 'Open pull request #254' })).toBeVisible();
  const history = page.getByRole('list', { name: 'History' });
  await expect(history.getByRole('listitem')).toHaveText([
    /Approved.*tobi/,
    /Create pull request.*Done/,
    /Repair: regenerate-lockfile.*Done/,
  ]);
  await page.screenshot({ path: testInfo.outputPath('request-awaiting.png') });
  await page.getByRole('button', { name: 'Confirm merge' }).click();
  const dialog = page.getByRole('dialog', { name: 'Merge this update?' });
  await expect(dialog.getByText(headSha)).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm merge' }).click();

  await expect(page.getByText('Merging', { exact: true })).toBeVisible();
  expect(confirmed).toEqual({ headSha });
  await expect(dialog).toHaveCount(0);
});

test('links the failed check and cancels an update that needs help', async ({ page }, testInfo) => {
  let request = createRequest({
    failureUrl: 'https://github.com/tobiaswaelde/ezrepo/actions/runs/1',
    headSha,
    jobs: [createJob('APPLY', 'SUCCEEDED'), createJob('REPAIR', 'FAILED', { errorCode: 'RULE_FAILED' })],
    state: 'NEEDS_HELP',
  });
  await mockShell(page);
  await mockRequest(page, () => request);
  await page.route('**/api/v1/update-requests/request-1/cancel', (route) => {
    request = { ...request, cancelReason: 'USER', state: 'CANCELLED' } as typeof request;
    return route.fulfill({ json: request });
  });
  await page.setViewportSize({ height: 844, width: 390 });
  await page.goto('/updates/request-1');

  await expect(page.getByRole('link', { name: 'Open failed check' })).toHaveAttribute('href', /actions\/runs\/1$/);
  await expect(page.getByText(/The repair failed/)).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(
    true,
  );
  await page.screenshot({ fullPage: true, path: testInfo.outputPath('request-help-mobile.png') });
  page.on('dialog', (dialog) => void dialog.accept());
  await page.getByRole('button', { name: 'Cancel update' }).click();

  await expect(page.getByText(/Canceled by a user/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel update' })).toHaveCount(0);
});

test('allows one AI repair and asks for the merge afterward', async ({ page }, testInfo) => {
  let request = createRequest({
    failureUrl: 'https://github.com/tobiaswaelde/ezrepo/actions/runs/1',
    headSha,
    jobs: [createJob('APPLY', 'SUCCEEDED')],
    pullRequestNumber: '254',
    state: 'NEEDS_HELP',
  });
  let confirmed: unknown;
  await mockShell(page);
  await mockRequest(page, () => request);
  await page.route('**/api/v1/update-requests/request-1/ai-repair', (route) => {
    confirmed = route.request().postDataJSON();
    request = {
      ...request,
      aiRepairBlocker: 'ALREADY_ATTEMPTED',
      jobs: [...request.jobs, createJob('AI_REPAIR', 'LEASED', { finishedAt: null })],
      state: 'AI_REPAIRING',
    } as unknown as typeof request;
    return route.fulfill({ json: request });
  });
  await page.goto('/updates/request-1');

  await page.getByRole('button', { name: 'Allow AI repair' }).click();
  const dialog = page.getByRole('dialog', { name: 'Allow one AI repair?' });
  await expect(dialog.getByText(/up to 30 minutes/)).toBeVisible();
  await expect(dialog.getByText(headSha)).toBeVisible();
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('ai-repair-dialog.png') });
  expect(confirmed).toBeUndefined();
  await dialog.getByRole('button', { name: 'Allow AI repair' }).click();

  await expect(page.getByText('AI repair running')).toBeVisible();
  expect(confirmed).toEqual({ headSha });
  await expect(page.getByRole('button', { name: 'Allow AI repair' })).toHaveCount(0);

  request = { ...request, state: 'AWAITING_MERGE' };
  await page.getByRole('button', { name: 'Refresh' }).click();
  await expect(page.getByRole('button', { name: 'Confirm merge' })).toBeVisible();
});

test('explains why no AI repair is available', async ({ page }, testInfo) => {
  let request = createRequest({
    aiRepairBlocker: 'NO_CODING_PROJECT',
    headSha,
    jobs: [createJob('APPLY', 'SUCCEEDED'), createJob('AI_REPAIR', 'FAILED', { errorCode: 'TIME_LIMIT' })],
    pullRequestNumber: '254',
    state: 'NEEDS_HELP',
  });
  await mockShell(page);
  await mockRequest(page, () => request);
  await page.goto('/updates/request-1');

  await expect(page.getByText(/no coding project is linked/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Allow AI repair' })).toHaveCount(0);

  request = { ...request, aiRepairBlocker: 'ALREADY_ATTEMPTED' } as unknown as typeof request;
  await page.reload();
  await expect(page.getByText('The AI attempt for this update was already used.')).toBeVisible();
  await expect(page.getByText(/The time limit was reached/)).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('ai-repair-used.png') });
});

test('explains why approval is unavailable and lists recent approvals', async ({ page }, testInfo) => {
  await mockShell(page, {
    recent: [createRequest({ state: 'NEEDS_HELP' })],
    repositories: [{ ...status, blocker: 'NO_CHECKS' }],
    updates: [createUpdate('update-1', 'vitest', 'PATCH')],
  });
  await page.goto('/updates');

  await expect(page.getByText('No pull request with checks was found.')).toBeVisible();
  await expect(page.getByRole('row', { name: /vitest/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Approve/ })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /^Select/ })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'Approved updates' }).getByRole('link')).toContainText('Needs help');
  await page.screenshot({ path: testInfo.outputPath('updates-blocked.png') });
});

test('shows viewers the progress without any action', async ({ page }) => {
  await mockShell(page, {
    repositories: [{ ...status, canManage: false }],
    role: 'VIEWER',
    updates: [createUpdate('update-1', 'vite', 'PATCH'), createUpdate('update-2', 'nuxt', 'PATCH', 'request-1')],
  });
  await mockRequest(page, () => createRequest({ canManage: false, headSha, state: 'AWAITING_MERGE' }));
  await page.goto('/updates');
  await expect(page.getByRole('row', { name: /vite/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /nuxt/ }).getByRole('link')).toHaveText('Waiting for the runner');
  await expect(page.getByRole('button', { name: /Approve/ })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: /^Select/ })).toHaveCount(0);

  await page.goto('/updates/request-1');
  await expect(page.getByText('Waiting for confirmation')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Confirm merge' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Cancel update' })).toHaveCount(0);
});
