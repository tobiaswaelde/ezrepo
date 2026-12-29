import { expect, type Page } from '@playwright/test';

const emptyPage = {
  items: [],
  meta: { hasNextPage: false, hasPrevPage: false, itemCount: 0, page: 1, pageCount: 0, perPage: 25 },
};
const timestamp = '2026-09-09T13:05:00.000Z';
const summaryCounts = { cancelled: 0, failed: 0, skipped: 0, success: 0, unknown: 0 };

const repository = {
  enabled: true,
  id: 'repository-1',
  issueRetentionDays: null,
  lastSyncAt: timestamp,
  name: 'ezrepo',
  owner: 'tobiaswaelde',
  providerAccountId: 'provider-1',
  pullRequestRetentionDays: null,
  syncState: { lastError: null, scopes: [], status: 'IDLE' },
  updatesEnabled: false,
  url: 'https://github.com/tobiaswaelde/ezrepo',
  workflowRunRetentionDays: null,
};

/** Responses that are not an empty page, by path below the API version. */
const responses: Record<string, unknown> = {
  'browser-push': { available: false, publicKey: null, subscriptionCount: 0 },
  'dashboard/awaiting-approval': [],
  'dashboard/failures': [],
  'dashboard/latest-runs': [],
  'dashboard/repositories': [],
  'dashboard/summary': {
    awaitingApprovalCount: 0,
    completedCount: 0,
    medianDurationMs: null,
    queuedCount: 0,
    runningCount: 0,
    statuses: summaryCounts,
    successRate: 0,
    totalRunDurationMs: 0,
  },
  'dashboard/trend': [],
  'issues/filter-options': { assignees: [], authors: [], labels: [], milestones: [] },
  'issues/summary': { assigned: 0, open: 0, recentlyUpdated: 0, stale: 0 },
  'jobs/repository-sync/summary': { failed: 0, idle: 0, pending: 0, running: 0, warning: 0 },
  'mcp-tokens': [],
  'notification-channels/manageable-repositories': [],
  'package-updates/overview': { available: 0, inventories: [], major: 0, managers: [], repositories: 0, security: 0 },
  'pull-requests/filter-options': { assignees: [], authors: [], labels: [], milestones: [] },
  'pull-requests/summary': { drafts: 0, failedWorkflows: 0, open: 0, workflowApprovalRequired: 0 },
  'repositories/repository-1': repository,
  'repositories/repository-1/memberships': [],
  'repositories/repository-1/workflow-filters': [],
  'repositories/webhook-configurations': [],
  runners: [],
  'security-alerts/filter-options': {
    availability: [],
    ecosystems: [],
    packages: [],
    rules: [],
    scanners: [],
    secretProviders: [],
    secretTypes: [],
  },
  'security-alerts/summary': { code: 0, dependency: 0, secret: 0, unavailableRepositories: 0 },
  'update-requests/repositories': [],
  'version/latest': { latest: null },
};

/** Resources of the application shell that must load for a page to appear. */
const shellResponses: Record<string, unknown> = {
  'auth/me': {
    authProvider: 'LOCAL',
    avatarUpdatedAt: null,
    firstName: 'Vera',
    id: 'administrator-id',
    lastName: 'Admin',
    role: 'SYSTEM_ADMIN',
    username: 'vera',
  },
  settings: {
    dateTimeFormat: 'LOCALE_MEDIUM',
    issueRetentionDays: 90,
    pullRequestRetentionDays: 90,
    workflowRunRetentionDays: 90,
  },
};

/** Changes to an otherwise empty workspace. */
export interface WorkspaceOptions {
  /** Decide for each path below the API version whether its request fails. */
  fail?: (path: string) => boolean;
  /** Whether requests of the application shell can also fail. Without the user, no page opens. */
  failSettings?: boolean;
}

/** Sign in an administrator to an empty workspace whose requests can fail. */
export async function mockWorkspace(page: Page, options: WorkspaceOptions = {}): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/v1\//, '');
    const isShell = path === 'auth/me' || (path === 'settings' && !options.failSettings);
    if (!isShell && options.fail?.(path)) {
      return route.fulfill({ json: { message: 'Internal server error', statusCode: 500 }, status: 500 });
    }
    return route.fulfill({ json: shellResponses[path] ?? responses[path] ?? emptyPage });
  });
}

/** Check that neither the document nor the content area of the page scrolls sideways. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  await expect
    .poll(() =>
      page.evaluate(() =>
        Math.max(
          ...[document.documentElement, ...document.querySelectorAll('#main-content, [data-page-content]')].map(
            (element) => element.scrollWidth - element.clientWidth,
          ),
        ),
      ),
    )
    .toBe(0);
}
