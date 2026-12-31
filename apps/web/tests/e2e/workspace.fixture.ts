import { expect, type Page } from '@playwright/test';

import { createItem } from './inbox.fixture';

const emptyPage = {
  items: [],
  meta: { hasNextPage: false, hasPrevPage: false, itemCount: 0, page: 1, pageCount: 0, perPage: 25 },
};
const timestamp = '2026-09-09T13:05:00.000Z';
const summaryCounts = { cancelled: 0, failed: 0, skipped: 0, success: 0, unknown: 0 };

export const repository = {
  agentTasksEnabledAt: null,
  agentTimeLimitMinutes: 120,
  codingAgent: 'OPENCODE',
  codingProjectKey: null,
  enabled: true,
  id: 'repository-1',
  issueRetentionDays: null,
  labelsEnabledAt: null,
  mergesEnabledAt: null,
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

const workItemIssue = createItem('item-1');
const workItemPullRequest = createItem('item-2', { kind: 'PULL_REQUEST' });

export const securityAlert = {
  description: 'Upgrade the affected dependency.',
  ecosystem: 'npm',
  fixedVersion: '7.1.2',
  id: 'alert-1',
  identifiers: ['CVE-2026-0001'],
  kind: 'DEPENDENCY',
  location: null,
  manifest: 'pnpm-lock.yaml',
  packageName: 'vite',
  providerCreatedAt: timestamp,
  providerType: 'GITHUB',
  providerUpdatedAt: timestamp,
  providerUrl: 'https://github.test/ezrepo/security/dependabot/1',
  repositoryId: 'repository-1',
  repositoryName: 'ezrepo',
  repositoryOwner: 'tobiaswaelde',
  resolution: null,
  resolvedAt: null,
  ruleId: null,
  scanner: 'Dependabot',
  secretProvider: null,
  secretType: null,
  severity: 'HIGH',
  state: 'OPEN',
  title: 'Vite path traversal',
  tool: null,
  vulnerableRange: '<7.1.2',
};

const updateRequest = {
  aiRepairBlocker: null,
  aiTimeLimitMinutes: 30,
  canManage: true,
  cancelReason: null,
  createdAt: timestamp,
  decisions: [],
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
  jobs: [],
  pullRequestNumber: null,
  pullRequestUrl: null,
  repositoryId: 'repository-1',
  repositoryName: 'ezrepo',
  repositoryOwner: 'tobiaswaelde',
  runnerLastSeenAt: timestamp,
  state: 'QUEUED',
  stateChangedAt: timestamp,
  updateType: 'PATCH',
};

/** Built-in prompts, as the API describes them. */
export const prompts = ['PLAN', 'IMPLEMENT', 'REQUEST_CHANGES'].map((kind) => ({
  body: `${kind} for issue #{{issue.number}}\n\n{{${kind === 'REQUEST_CHANGES' ? 'feedback' : 'issue.body'}}}`,
  inheritedBody: `${kind} for issue #{{issue.number}}\n\n{{${kind === 'REQUEST_CHANGES' ? 'feedback' : 'issue.body'}}}`,
  kind,
  placeholders: [
    'issue.number',
    'issue.title',
    'issue.body',
    'issue.url',
    'repository',
    'branch',
    ...(kind === 'REQUEST_CHANGES' ? ['feedback'] : []),
  ],
  requiredPlaceholders: kind === 'PLAN' ? ['issue.body'] : kind === 'REQUEST_CHANGES' ? ['feedback'] : [],
  source: 'BUILT_IN',
  updatedAt: null,
  updatedByUsername: null,
}));

/** Responses that are not an empty page, by path below the API version. */
const responses: Record<string, unknown> = {
  'api-tokens': [],
  'auth/oidc/config': {
    allowHttpIssuer: false,
    allowUnmatchedViewer: false,
    callbackUrl: 'https://ezrepo.test/api/auth/oidc/callback',
    clientId: null,
    clientSecretConfigured: false,
    configRevision: 0,
    enabled: false,
    groupsClaim: 'groups',
    issuer: null,
    managerGroups: [],
    observedGroups: [],
    providerName: null,
    scopes: [],
    secretDecryptable: true,
    systemAdministratorGroups: [],
    updatedAt: timestamp,
    viewerGroups: [],
  },
  // Automatic guides would cover the pages of other tests.
  'auth/me/guides': { autoStart: false, states: [] },
  'browser-push': { available: false, endpointHashes: [], publicKey: null, subscriptionCount: 0 },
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
  'issues/issue-1': { ...workItemIssue.issue, id: 'issue-1' },
  'issues/filter-options': { assignees: [], authors: [], labels: [], milestones: [] },
  'issues/summary': { assigned: 0, open: 0, recentlyUpdated: 0, stale: 0 },
  'jobs/repository-sync/summary': { failed: 0, idle: 0, pending: 0, running: 0, warning: 0 },
  'mcp-tokens': [],
  'notification-channels/manageable-repositories': [],
  'prompt-templates': prompts,
  'package-updates/overview': { available: 0, inventories: [], major: 0, managers: [], repositories: 0, security: 0 },
  'pull-requests/pull-request-1': { ...workItemPullRequest.pullRequest, id: 'pull-request-1' },
  'pull-requests/filter-options': { assignees: [], authors: [], labels: [], milestones: [] },
  'pull-requests/summary': { drafts: 0, failedWorkflows: 0, open: 0, workflowApprovalRequired: 0 },
  'repositories/repository-1': repository,
  'repositories/repository-1/memberships': [],
  'repositories/repository-1/workflow-filters': [],
  'repositories/webhook-configurations': [],
  runners: [],
  'security-alerts/alert-1': securityAlert,
  'security-alerts/filter-options': {
    availability: [],
    ecosystems: [],
    packages: [],
    rules: [],
    scanners: [],
    secretProviders: [],
    secretTypes: [],
  },
  'security-alerts/summary': {
    open: { CODE: 0, DEPENDENCY: 0, SECRET: 0 },
    severity: { CRITICAL: 0, HIGH: 0, INFO: 0, LOW: 0, MEDIUM: 0, UNKNOWN: 0 },
    unavailableRepositories: 1,
  },
  'setup-progress': {
    providerAccount: true,
    repository: true,
    targetRepositoryId: null,
    webhookConfigured: true,
    webhookReceived: true,
  },
  'update-requests/repositories': [],
  'update-requests/request-1': updateRequest,
  'version/latest': { latest: null },
  'work-items': { ...emptyPage, items: [workItemIssue], meta: { ...emptyPage.meta, itemCount: 1, pageCount: 1 } },
  'work-items/item-1': workItemIssue,
  'work-items/item-1/comments': { comments: [] },
  'work-items/summary': { finished: 0, inProgress: 0, needsDecision: 1 },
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
  'auth/setup-status': { initialized: true },
  settings: {
    dateTimeFormat: 'LOCALE_MEDIUM',
    issueRetentionDays: 90,
    pullRequestRetentionDays: 90,
    workflowRunRetentionDays: 90,
  },
};

/** Response of an API whose database misses migrations. */
export const outdatedResponse = { json: { code: 'DATABASE_SCHEMA_OUTDATED', statusCode: 503 }, status: 503 };

/** Changes to an otherwise empty workspace. */
export interface WorkspaceOptions {
  /** Decide for each path below the API version whether its request fails. */
  fail?: (path: string) => boolean;
  /** Whether requests of the application shell can also fail. Without the user, no page opens. */
  failSettings?: boolean;
  /** Response of failing requests. */
  failure?: { json: object; status: number };
  /** Role of the signed-in user. */
  role?: string;
  /** State of the database schema in the health endpoint. */
  schema?: () => string;
  /** Whether the first administrator exists. */
  initialized?: boolean;
  /** Whether a user is signed in. */
  signedIn?: boolean;
}

/** Sign in an administrator to an empty workspace whose requests can fail. */
export async function mockWorkspace(page: Page, options: WorkspaceOptions = {}): Promise<void> {
  if (options.signedIn !== false)
    await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/health', (route) =>
    route.fulfill({
      json: { api: 'ok', database: 'ok', providers: [], schema: options.schema?.() ?? 'ok', status: 'ok' },
    }),
  );
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/v1\//, '');
    const isShell = path.startsWith('auth/') ? path in shellResponses : path === 'settings' && !options.failSettings;
    if (!isShell && options.fail?.(path)) {
      return route.fulfill(
        options.failure ?? { json: { message: 'Internal server error', statusCode: 500 }, status: 500 },
      );
    }
    if (path === 'auth/me' && options.role) {
      return route.fulfill({ json: { ...(shellResponses[path] as object), role: options.role } });
    }
    if (path === 'auth/setup-status') return route.fulfill({ json: { initialized: options.initialized ?? true } });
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
