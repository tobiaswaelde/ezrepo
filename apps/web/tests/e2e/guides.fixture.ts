import type { Page } from '@playwright/test';

import { repository } from './workspace.fixture';

/** Saved result of a guide. */
export interface SavedState {
  key: string;
  status: string;
  version: number;
}

/**
 * Answer requests for guides from memory, like the API would for one user.
 *
 * @param page - Page with the application.
 * @param options - Saved results, the automatic start, and whether the results fail to load.
 * @returns The stored results, which change with the requests.
 */
export async function mockGuides(
  page: Page,
  options: { autoStart?: boolean; fails?: boolean; states?: SavedState[] } = {},
) {
  const guides = { autoStart: options.autoStart ?? true, states: options.states ?? [] };
  await page.route('**/api/v1/auth/me/guides', async (route) => {
    if (options.fails) return route.fulfill({ json: {}, status: 500 });
    const method = route.request().method();
    if (method === 'PATCH') Object.assign(guides, route.request().postDataJSON());
    if (method === 'DELETE') {
      guides.states = [];
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: guides });
  });
  await page.route('**/api/v1/auth/me/guides/*', async (route) => {
    const key = route.request().url().split('/').at(-1)!;
    const state = { key, ...(route.request().postDataJSON() as Omit<SavedState, 'key'>) };
    guides.states = [...guides.states.filter((entry) => entry.key !== key), state];
    return route.fulfill({ json: { ...state, updatedAt: '2026-01-01T00:00:00.000Z' } });
  });
  return guides;
}

const timestamp = '2026-09-09T13:05:00.000Z';
const base = {
  providerCreatedAt: timestamp,
  providerType: 'GITHUB',
  providerUpdatedAt: timestamp,
  repositoryId: 'repository-1',
  repositoryName: 'ezrepo',
  repositoryOwner: 'tobiaswaelde',
  url: 'https://github.test/entry',
};
const run = {
  ...base,
  completedAt: timestamp,
  displayTitle: 'Deploy main',
  durationMs: 60_000,
  id: 'run-1',
  reviewUrl: null,
  startedAt: timestamp,
  status: 'FAILED',
  workflowName: 'Deployment',
};
const alert = {
  ...base,
  id: 'alert-1',
  providerUrl: base.url,
  severity: 'HIGH',
  state: 'OPEN',
  title: 'Path traversal',
};
const workItem = { ...base, author: null, id: 'work-1', labels: [], number: '7', state: 'OPEN', title: 'First entry' };
const updateRequest = { ...base, id: 'request-1', items: [], state: 'QUEUED', stateChangedAt: timestamp };

/** First entry of each list, by path below the API version. */
const entries: Record<string, object> = {
  issues: workItem,
  'jobs/repository-sync': {
    ...base,
    attempt: 0,
    id: 'repository-1',
    lastError: null,
    progressCurrent: null,
    progressPhase: null,
    progressTotal: null,
    providerName: 'GitHub',
    requestedAt: null,
    runAfter: null,
    scopes: ['WORKFLOWS'],
    startedAt: null,
    status: 'IDLE',
    warningKinds: [],
  },
  'notification-channels/query': {
    browserRecipients: [],
    canManage: true,
    createdAt: timestamp,
    deliveryMode: 'IMMEDIATE',
    enabled: true,
    eventSubscriptions: [],
    id: 'channel-1',
    name: 'Operations',
    type: 'GOTIFY',
    updatedAt: timestamp,
    urlScheme: 'gotifys',
  },
  'notification-deliveries/query': {
    ...base,
    attempts: [],
    createdAt: timestamp,
    dueAt: timestamp,
    eventType: null,
    finalError: null,
    id: 'delivery-1',
    kind: 'TEST',
    nextAttemptAt: null,
    status: 'DELIVERED',
    subjectTitle: 'Test',
    subjectUrl: null,
  },
  'package-updates': {
    ...base,
    activeRequestId: null,
    activeRequestState: null,
    createdAt: timestamp,
    currentVersion: '1.0.0',
    fixesSecurityAlert: false,
    id: 'update-1',
    manager: 'npm',
    manifest: 'package.json',
    newVersion: '1.0.1',
    packageName: 'vite',
    updateType: 'PATCH',
  },
  'provider-accounts': {
    baseUrl: null,
    displayName: 'GitHub',
    enabled: true,
    id: 'provider-1',
    lastSyncAt: null,
    providerType: 'GITHUB',
  },
  'pull-requests': { ...workItem, workflowApprovalRequired: false, workflowStatus: 'SUCCESS' },
  repositories: { ...repository, members: [], workflowRunCount: 1 },
  'security-alerts': alert,
  'update-requests': updateRequest,
  users: {
    authProvider: 'LOCAL',
    avatarUpdatedAt: null,
    createdAt: timestamp,
    firstName: 'Vera',
    id: 'user-1',
    lastName: 'Admin',
    role: 'VIEWER',
    updatedAt: timestamp,
    username: 'vera',
  },
  'workflow-runs': run,
  'workflow-runs/awaiting-approval': run,
  'workflow-runs/needs-attention': run,
};

/** Fill every list of the workspace with one entry. */
export async function mockEntries(page: Page): Promise<void> {
  await page.route('**/api/v1/**', (route) => {
    const path = new URL(route.request().url()).pathname.replace(/^.*\/api\/v1\//u, '');
    if (path === 'update-requests/repositories') {
      const status = { ...base, blocker: null, canManage: true, runnerLastSeenAt: timestamp };
      return route.fulfill({ json: [status] });
    }
    const entry = entries[path];
    if (!entry) return route.fallback();
    const meta = { hasNextPage: false, hasPrevPage: false, itemCount: 1, page: 1, pageCount: 1, perPage: 25 };
    return route.fulfill({ json: { items: [entry], meta } });
  });
}
