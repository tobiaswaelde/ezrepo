import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { GitHubActionsAdapter } from './github-actions.adapter.js';

const fixtureDirectory = resolve(__dirname, 'fixtures');
const readFixture = (name: string): unknown => JSON.parse(readFileSync(resolve(fixtureDirectory, name), 'utf8'));

describe('GitHubActionsAdapter', () => {
  const context = { accessToken: 'token', baseUrl: null, providerAccountId: 'account' };

  it('retains GitHub rate-limit timing without exposing the response body', async () => {
    const adapter = new GitHubActionsAdapter(
      jest.fn().mockResolvedValue(new Response('sensitive', { headers: { 'retry-after': '60' }, status: 429 })),
    );

    await expect(adapter.listRepositories(context)).rejects.toMatchObject({
      message: 'GitHub API request failed with status 429.',
      retryAt: expect.any(Date),
      status: 429,
    });
  });

  it('maps repositories and normalizes workflow runs through read-only requests', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(readFixture('repositories.json'))))
      .mockResolvedValueOnce(new Response(JSON.stringify(readFixture('workflow-runs.json'))));
    const adapter = new GitHubActionsAdapter(fetchFn);

    await expect(adapter.listRepositories(context)).resolves.toEqual([
      { providerRepositoryId: '1', owner: 'octo', name: 'ezrepo', url: 'https://github.com/octo/ezrepo' },
    ]);
    await expect(
      adapter.listWorkflowRuns(context, { providerRepositoryId: '1', owner: 'octo', name: 'ezrepo' }),
    ).resolves.toMatchObject([
      {
        displayTitle: 'CI',
        durationMs: 120_000,
        event: 'push',
        headBranch: 'main',
        headSha: '0123456789abcdef',
        providerRunId: '7',
        providerWorkflowId: '17',
        scopeKey: 'branch:main',
        status: 'SUCCESS',
        workflowKind: 'STANDARD',
        workflowName: 'CI',
        workflowPath: '.github/workflows/ci.yml',
      },
    ]);
    expect(fetchFn).toHaveBeenCalledWith(
      expect.stringContaining('/user/repos'),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token' }) }),
    );
  });

  it('paginates more than 100 incremental workflow runs', async () => {
    const workflowRun = (id: number) => ({
      conclusion: 'success',
      created_at: '2026-09-13T10:00:00Z',
      html_url: `https://github.com/octo/ezrepo/actions/runs/${id}`,
      id,
      name: 'CI',
      pull_requests: [],
      run_started_at: '2026-09-13T10:00:01Z',
      status: 'completed',
      updated_at: '2026-09-13T10:01:00Z',
      workflow_id: 17,
    });
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ workflow_runs: Array.from({ length: 100 }, (_, index) => workflowRun(index)) })),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ workflow_runs: [workflowRun(100)] })));

    await expect(
      new GitHubActionsAdapter(fetchFn).listWorkflowRuns(
        context,
        { providerRepositoryId: '1', owner: 'octo', name: 'ezrepo' },
        new Date('2026-09-13T09:00:00Z'),
      ),
    ).resolves.toHaveLength(101);
    expect(fetchFn).toHaveBeenNthCalledWith(2, expect.stringContaining('page=2&per_page=100'), expect.anything());
  });

  it('resolves renamed repository metadata through the previous repository path', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          id: 1,
          name: 'renamed',
          html_url: 'https://github.com/new-owner/renamed',
          owner: { login: 'new-owner' },
        }),
      ),
    );

    await expect(
      new GitHubActionsAdapter(fetchFn).getRepository(context, {
        providerRepositoryId: '1',
        owner: 'octo',
        name: 'ezrepo',
      }),
    ).resolves.toEqual({
      providerRepositoryId: '1',
      owner: 'new-owner',
      name: 'renamed',
      url: 'https://github.com/new-owner/renamed',
    });
    expect(fetchFn).toHaveBeenCalledWith(expect.stringContaining('/repos/octo/ezrepo'), expect.anything());
  });

  it('returns null when the tracked GitHub repository is unavailable', async () => {
    const adapter = new GitHubActionsAdapter(jest.fn().mockResolvedValue(new Response(null, { status: 404 })));
    await expect(
      adapter.getRepository(context, { providerRepositoryId: '1', owner: 'octo', name: 'missing' }),
    ).resolves.toBeNull();
  });

  it('accepts only correctly signed GitHub webhooks', async () => {
    const adapter = new GitHubActionsAdapter();
    const payload = Buffer.from(JSON.stringify(readFixture('webhook.json')));
    const signature = `sha256=${createHmac('sha256', 'secret').update(payload).digest('hex')}`;

    await expect(
      adapter.verifyWebhook({
        headers: { 'x-github-event': 'workflow_run', 'x-hub-signature-256': signature },
        payload,
        signingSecret: 'secret',
      }),
    ).resolves.toEqual({ event: 'workflow_run', providerRepositoryId: '1', syncScopes: ['WORKFLOWS'] });
  });

  it('maps waiting runs and their pull request without issuing a provider write', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          workflow_runs: [
            {
              conclusion: null,
              created_at: '2026-09-09T08:00:00Z',
              html_url: 'https://github.com/octo/ezrepo/actions/runs/8',
              id: 8,
              name: 'Deploy',
              workflow_id: 18,
              path: '.github/workflows/deploy.yml',
              display_title: 'Deploy pull request',
              event: 'pull_request',
              head_branch: 'feature/deploy',
              head_sha: 'abcdef',
              pull_requests: [{ number: 42 }],
              run_started_at: '2026-09-09T08:01:00Z',
              status: 'waiting',
              updated_at: '2026-09-09T08:02:00Z',
            },
          ],
        }),
      ),
    );
    const adapter = new GitHubActionsAdapter(fetchFn);

    await expect(
      adapter.listWorkflowRuns(context, { providerRepositoryId: '1', owner: 'octo', name: 'ezrepo' }),
    ).resolves.toMatchObject([
      {
        awaitingApproval: true,
        changeRequestNumber: '42',
        displayTitle: 'Deploy pull request',
        reviewUrl: 'https://github.com/octo/ezrepo/pull/42',
        scopeKey: 'change-request:42',
        status: 'QUEUED',
      },
    ]);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it('resolves an approval-gated pull request from its head commit when GitHub omits it from a workflow run', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            workflow_runs: [
              {
                conclusion: 'action_required',
                created_at: '2026-09-01T08:19:23Z',
                display_title: 'Update Jest',
                event: 'pull_request',
                head_branch: 'dependabot/npm_and_yarn/jest-30.5.0',
                head_sha: '3ad072db',
                html_url: 'https://github.com/octo/ezrepo/actions/runs/9',
                id: 9,
                name: 'CI',
                run_started_at: '2026-09-01T08:19:25Z',
                status: 'completed',
                updated_at: '2026-09-01T08:20:00Z',
                workflow_id: 17,
              },
            ],
          }),
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify([{ number: 14 }])));
    const adapter = new GitHubActionsAdapter(fetchFn);

    await expect(
      adapter.listWorkflowRuns(context, { providerRepositoryId: '1', owner: 'octo', name: 'ezrepo' }),
    ).resolves.toMatchObject([
      {
        awaitingApproval: true,
        changeRequestNumber: '14',
        reviewUrl: 'https://github.com/octo/ezrepo/pull/14',
        scopeKey: 'change-request:14',
        status: 'QUEUED',
      },
    ]);
    expect(fetchFn).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('/repos/octo/ezrepo/commits/3ad072db/pulls?per_page=1'),
      expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token' }) }),
    );
  });

  it('classifies dynamic Dependabot updates under one stable internal workflow', async () => {
    const fetchFn = jest.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          workflow_runs: [
            {
              conclusion: 'failure',
              created_at: '2026-09-09T12:52:58Z',
              display_title: 'npm_and_yarn in /. for brace-expansion - Update #1566127419',
              event: 'dynamic',
              head_branch: 'main',
              head_sha: '3ba01f8e',
              html_url: 'https://github.com/octo/ezrepo/actions/runs/34353631785',
              id: 34353631785,
              name: 'npm_and_yarn in /. for brace-expansion - Update #1566127419',
              path: 'dynamic/dependabot/dependabot-updates',
              pull_requests: [],
              run_started_at: '2026-09-09T12:53:01Z',
              status: 'completed',
              updated_at: '2026-09-09T12:54:11Z',
              workflow_id: 204858725,
            },
            {
              conclusion: 'failure',
              created_at: '2026-09-09T12:23:48Z',
              display_title: 'npm_and_yarn in /. for brace-expansion - Update #1566075990',
              event: 'dynamic',
              head_branch: 'main',
              head_sha: '53df4d60',
              html_url: 'https://github.com/octo/ezrepo/actions/runs/34350764213',
              id: 34350764213,
              name: 'npm_and_yarn in /. for brace-expansion - Update #1566075990',
              path: 'dynamic/dependabot/dependabot-updates',
              pull_requests: [],
              run_started_at: '2026-09-09T12:24:00Z',
              status: 'completed',
              updated_at: '2026-09-09T12:24:39Z',
              workflow_id: 204858725,
            },
          ],
        }),
      ),
    );

    const runs = await new GitHubActionsAdapter(fetchFn).listWorkflowRuns(context, {
      name: 'ezrepo',
      owner: 'octo',
      providerRepositoryId: '1',
    });

    expect(runs).toHaveLength(2);
    expect(runs.map((run) => run.providerWorkflowId)).toEqual(['204858725', '204858725']);
    expect(runs.map((run) => run.workflowName)).toEqual(['Dependabot Updates', 'Dependabot Updates']);
    expect(runs.map((run) => run.workflowKind)).toEqual(['DEPENDABOT_INTERNAL', 'DEPENDABOT_INTERNAL']);
    expect(runs.map((run) => run.displayTitle)).toEqual([
      'npm_and_yarn in /. for brace-expansion - Update #1566127419',
      'npm_and_yarn in /. for brace-expansion - Update #1566075990',
    ]);
  });
});

describe('GitHubActionsAdapter change requests', () => {
  const context = { accessToken: 'token', baseUrl: null, providerAccountId: 'account' };
  const repository = { name: 'ezrepo', owner: 'octo', providerRepositoryId: '1' };

  it.each([
    ['open', null, 'OPEN'],
    ['closed', null, 'CLOSED'],
    ['closed', '2026-09-12T10:00:00.000Z', 'MERGED'],
  ] as const)('normalizes a %s pull request with merged-at %s as %s', async (state, mergedAt, expected) => {
    const adapter = new GitHubActionsAdapter(
      jest.fn().mockResolvedValue(new Response(JSON.stringify({ base: { ref: 'main' }, merged_at: mergedAt, state }))),
    );

    await expect(adapter.getChangeRequestState(context, repository, '42')).resolves.toEqual({
      mergedAt: mergedAt ? new Date(mergedAt) : null,
      state: expected,
      targetBranch: 'main',
    });
  });

  it('normalizes issue and pull-request fixtures without mixing GitHub issue kinds', async () => {
    const adapter = new GitHubActionsAdapter(
      jest
        .fn()
        .mockResolvedValueOnce(new Response(JSON.stringify(readFixture('issues.json'))))
        .mockResolvedValueOnce(new Response(JSON.stringify(readFixture('pull-requests.json')))),
    );
    const query = { includeAllOpen: false, updatedAfter: new Date('2026-08-01T00:00:00Z') };
    await expect(adapter.listIssues(context, repository, query)).resolves.toMatchObject([
      { labels: [{ name: 'bug' }], number: '7', providerIssueId: '70', state: 'OPEN' },
    ]);
    await expect(adapter.listPullRequests(context, repository, query)).resolves.toMatchObject([
      {
        draft: true,
        headSha: '9f2c0b7f4c1d4e6a8b0c2d4e6f8a0b1c2d3e4f50',
        number: '8',
        sourceBranch: 'feature/work',
        targetBranch: 'main',
      },
    ]);
  });

  it('returns null when the pull request is unavailable', async () => {
    const adapter = new GitHubActionsAdapter(jest.fn().mockResolvedValue(new Response(null, { status: 404 })));
    await expect(adapter.getChangeRequestState(context, repository, '42')).resolves.toBeNull();
  });
});

describe('GitHubActionsAdapter comments', () => {
  const context = { accessToken: 'token', baseUrl: null, providerAccountId: 'account' };
  const repository = { name: 'ezrepo', owner: 'octo', providerRepositoryId: '1' };
  const comment = { body: 'Text', created_at: '2026-01-01T00:00:00Z', html_url: 'https://github.test/c', id: 1 };

  it('reads and normalizes all comments', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(Array.from({ length: 100 }, () => comment))))
      .mockResolvedValueOnce(
        new Response(JSON.stringify([{ ...comment, body: null, user: { id: 5, login: 'octo' } }])),
      );
    const result = await new GitHubActionsAdapter(fetchFn).listComments(context, repository, '7');
    expect(result.truncated).toBe(false);
    expect(result.comments).toHaveLength(101);
    expect(result.comments[0]).toMatchObject({ author: null, body: 'Text', providerCommentId: '1' });
    expect(result.comments[100]).toMatchObject({ author: { username: 'octo' }, body: '' });
    expect(fetchFn.mock.calls[0]?.[0]).toContain('/repos/octo/ezrepo/issues/7/comments?page=1&per_page=100');
  });

  it('limits the requests for long discussions', async () => {
    const fetchFn = jest.fn(() =>
      Promise.resolve(new Response(JSON.stringify(Array.from({ length: 100 }, () => comment)))),
    );
    const result = await new GitHubActionsAdapter(fetchFn).listComments(context, repository, '7');
    expect(result).toMatchObject({ truncated: true });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
});

describe('GitHubActionsAdapter security alerts', () => {
  const context = { accessToken: 'token', baseUrl: null, providerAccountId: 'account' };
  const repository = { name: 'ezrepo', owner: 'octo', providerRepositoryId: '1' };

  it('normalizes all three alert APIs without retaining secret material', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              created_at: '2026-09-01T00:00:00Z',
              dependency: { manifest_path: 'package.json', package: { ecosystem: 'npm', name: 'vite' } },
              html_url: 'https://github.test/dependabot/1',
              number: 1,
              security_advisory: { identifiers: [{ type: 'CVE', value: 'CVE-1' }], severity: 'high', summary: 'Vite' },
              security_vulnerability: { vulnerable_version_range: '<1.0.0' },
              state: 'open',
              updated_at: '2026-09-02T00:00:00Z',
            },
          ]),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              created_at: '2026-09-01T00:00:00Z',
              html_url: 'https://github.test/code/2',
              most_recent_instance: { location: { path: 'src/index.ts', start_line: 4 } },
              number: 2,
              rule: { id: 'js/rule', name: 'Rule', security_severity_level: 'medium' },
              state: 'open',
              tool: { name: 'CodeQL' },
              updated_at: '2026-09-02T00:00:00Z',
            },
          ]),
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify([
            {
              created_at: '2026-09-01T00:00:00Z',
              html_url: 'https://github.test/secret/3',
              locations_url: 'https://api.github.test/secret/locations',
              number: 3,
              secret: 'must-not-survive',
              secret_type: 'github_personal_access_token',
              state: 'open',
              updated_at: '2026-09-02T00:00:00Z',
            },
          ]),
        ),
      );

    const result = await new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository);

    expect(result).toMatchObject([
      { alerts: [{ kind: 'DEPENDENCY', packageName: 'vite', severity: 'HIGH' }], availability: 'AVAILABLE' },
      { alerts: [{ kind: 'CODE', location: { path: 'src/index.ts', startLine: 4 } }], availability: 'AVAILABLE' },
      {
        alerts: [{ kind: 'SECRET', location: null, secretType: 'github_personal_access_token' }],
        availability: 'AVAILABLE',
      },
    ]);
    expect(JSON.stringify(result)).not.toContain('must-not-survive');
    expect(JSON.stringify(result)).not.toContain('locations_url');
    expect(fetchFn.mock.calls.every(([url]) => !String(url).includes('state=all'))).toBe(true);
  });

  it('keeps unavailable alert kinds independent', async () => {
    const fetchFn = jest
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 403 }))
      .mockResolvedValueOnce(new Response('[]'))
      .mockResolvedValueOnce(new Response(null, { status: 404 }));

    await expect(new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository)).resolves.toMatchObject([
      { availability: 'UNAVAILABLE', kind: 'DEPENDENCY' },
      { alerts: [], availability: 'AVAILABLE', kind: 'CODE' },
      { availability: 'UNAVAILABLE', kind: 'SECRET' },
    ]);
  });

  it('reads every Dependabot alert through cursors without sending the page parameter', async () => {
    const fetchFn = createAlertServer({
      dependabot: (url) =>
        url.searchParams.get('after') === 'cursor=='
          ? new Response(JSON.stringify(dependabotAlerts(101, 200)), {
              headers: { link: '<https://api.github.com/repositories/1/dependabot/alerts?before=x>; rel="prev"' },
            })
          : new Response(JSON.stringify(dependabotAlerts(1, 100)), {
              headers: {
                link:
                  '<https://api.github.com/repositories/1/dependabot/alerts?before=x>; rel="prev", ' +
                  '<https://attacker.test/alerts?per_page=100&after=cursor%3D%3D>; rel="next"',
              },
            }),
    });

    const [dependency] = await new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository);

    expect(dependency).toMatchObject({ availability: 'AVAILABLE', kind: 'DEPENDENCY' });
    expect(dependency!.alerts.map(({ providerAlertId }) => providerAlertId)).toEqual(
      Array.from({ length: 200 }, (_, index) => String(index + 1)),
    );
    const urls = fetchFn.mock.calls.map(([url]) => url);
    expect(urls.filter((url) => url.includes('/dependabot/'))).toEqual([
      'https://api.github.com/repos/octo/ezrepo/dependabot/alerts?per_page=100',
      'https://api.github.com/repos/octo/ezrepo/dependabot/alerts?per_page=100&after=cursor%3D%3D',
    ]);
    expect(urls.every((url) => new URL(url).host === 'api.github.com')).toBe(true);
  });

  it('accepts an empty Dependabot list and keeps page numbers for the other alert kinds', async () => {
    const fetchFn = createAlertServer({});

    await expect(new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository)).resolves.toMatchObject([
      { alerts: [], availability: 'AVAILABLE', kind: 'DEPENDENCY' },
      { alerts: [], availability: 'AVAILABLE', kind: 'CODE' },
      { alerts: [], availability: 'AVAILABLE', kind: 'SECRET' },
    ]);
    expect(fetchFn.mock.calls.map(([url]) => url)).toEqual([
      'https://api.github.com/repos/octo/ezrepo/dependabot/alerts?per_page=100',
      'https://api.github.com/repos/octo/ezrepo/code-scanning/alerts?page=1&per_page=100',
      'https://api.github.com/repos/octo/ezrepo/secret-scanning/alerts?page=1&per_page=100',
    ]);
  });

  it.each([400, 422])('keeps the other alert kinds available when one is rejected with status %i', async (status) => {
    const fetchFn = createAlertServer({
      'code-scanning': () => new Response(null, { status }),
      dependabot: () => new Response(JSON.stringify(dependabotAlerts(1, 1))),
    });

    await expect(new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository)).resolves.toMatchObject([
      { alerts: [{ providerAlertId: '1' }], availability: 'AVAILABLE', kind: 'DEPENDENCY' },
      {
        alerts: [],
        availability: 'UNAVAILABLE',
        kind: 'CODE',
        reason: 'The provider rejected the request for this alert type.',
      },
      { alerts: [], availability: 'AVAILABLE', kind: 'SECRET' },
    ]);
  });

  it('does not report a partial list when a later page is rejected', async () => {
    const fetchFn = createAlertServer({
      dependabot: (url) =>
        url.searchParams.has('after')
          ? new Response(null, { status: 422 })
          : new Response(JSON.stringify(dependabotAlerts(1, 100)), {
              headers: { link: '<https://api.github.com/alerts?per_page=100&after=next>; rel="next"' },
            }),
    });

    const [dependency] = await new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository);

    expect(dependency).toMatchObject({ alerts: [], availability: 'UNAVAILABLE', kind: 'DEPENDENCY' });
  });

  it.each<{ headers: Record<string, string>; status: number }>([
    { headers: {}, status: 401 },
    { headers: { 'x-ratelimit-remaining': '0' }, status: 403 },
    { headers: {}, status: 408 },
    { headers: {}, status: 425 },
    { headers: {}, status: 429 },
    { headers: {}, status: 500 },
  ])('keeps failing for account-wide and temporary errors with status $status', async ({ headers, status }) => {
    const fetchFn = createAlertServer({ dependabot: () => new Response(null, { headers, status }) });

    await expect(new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository)).rejects.toMatchObject({
      status,
    });
  });

  it('keeps failing for network errors', async () => {
    const fetchFn = createAlertServer({
      'secret-scanning': () => {
        throw new TypeError('fetch failed');
      },
    });

    await expect(new GitHubActionsAdapter(fetchFn).listSecurityAlerts(context, repository)).rejects.toThrow(TypeError);
  });
});

type AlertEndpoint = 'code-scanning' | 'dependabot' | 'secret-scanning';

/** Answer alert requests by URL and reject `page` for Dependabot alerts like GitHub does. */
function createAlertServer(handlers: Partial<Record<AlertEndpoint, (url: URL) => Response>>) {
  return jest.fn(async (input: string) => {
    const url = new URL(input);
    const endpoint = url.pathname.split('/').at(-2) as AlertEndpoint;
    if (endpoint === 'dependabot' && url.searchParams.has('page')) return new Response(null, { status: 400 });
    return handlers[endpoint]?.(url) ?? new Response('[]');
  });
}

/** Create minimal Dependabot alerts with consecutive numbers. */
function dependabotAlerts(first: number, last: number) {
  return Array.from({ length: last - first + 1 }, (_, index) => ({
    created_at: '2026-09-01T00:00:00Z',
    dependency: { manifest_path: 'package.json', package: { ecosystem: 'npm', name: 'vite' } },
    html_url: `https://github.test/dependabot/${first + index}`,
    number: first + index,
    state: 'open',
    updated_at: '2026-09-02T00:00:00Z',
  }));
}
