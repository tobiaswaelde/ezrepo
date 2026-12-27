import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const script = resolve(process.cwd(), '../../integrations/n8n/apply.mjs');
const branchName = 'ezrepo/8c0f7f2e-3f0b-4a57-8a6e-0e8f0c5f2b11';
const headSha = 'a'.repeat(40);
const success = { conclusion: 'success', status: 'completed' };

interface ProviderState {
  checkRuns: object[] | null;
  mergeStatus: number;
  pullRequest: { head: { ref: string; repo: { full_name: string }; sha: string }; merged: boolean; state: string };
  status: { state: string; total_count: number };
  workflowRuns: object[];
}

describe('runner script for update jobs', () => {
  let server: Server;
  let state: ProviderState;
  let requests: { body: string; line: string }[];
  let work: string;

  beforeEach(async () => {
    requests = [];
    state = {
      checkRuns: [success, { conclusion: 'skipped', status: 'completed' }],
      mergeStatus: 200,
      pullRequest: {
        head: { ref: branchName, repo: { full_name: 'owner/repository' }, sha: headSha },
        merged: false,
        state: 'open',
      },
      status: { state: 'pending', total_count: 0 },
      workflowRuns: [],
    };
    server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        const path = request.url!.split('?')[0]!;
        requests.push({ body, line: `${request.method} ${path}` });
        response.statusCode = request.method === 'PUT' ? state.mergeStatus : 200;
        if (path.endsWith('/check-runs') && !state.checkRuns) response.statusCode = 403;
        response.end(JSON.stringify(respond(path)));
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    work = mkdtempSync(join(tmpdir(), 'ezrepo-apply-'));
  });

  afterEach(async () => {
    await new Promise((done) => server.close(done));
    rmSync(work, { force: true, recursive: true });
  });

  /** Answer like the GitHub REST API. */
  function respond(path: string): unknown {
    if (path.endsWith('/check-runs')) return { check_runs: state.checkRuns };
    if (path.endsWith('/actions/runs')) return { workflow_runs: state.workflowRuns };
    if (path.endsWith('/status')) return state.status;
    if (path.endsWith('/pulls')) return [{ ...state.pullRequest, number: 12 }];
    return { ...state.pullRequest, number: 12 };
  }

  /** Run the script for one job. The program "renovate" does not exist here, so starting it fails the job. */
  async function runJob(job: object, repository = 'owner/repository'): Promise<object> {
    const { port } = server.address() as AddressInfo;
    const updates = { 'owner/repository': { endpoint: `http://127.0.0.1:${port}` } };
    writeFileSync(join(work, 'updates.json'), JSON.stringify(updates));
    writeFileSync(join(work, 'repository'), repository);
    writeFileSync(
      join(work, 'job.json'),
      JSON.stringify({ branchName, expectedHeadSha: headSha, items: [], pullRequestNumber: 12, ...job }),
    );
    await new Promise((done) =>
      spawn(process.execPath, [script, 'start'], {
        env: { EZREPO_UPDATES: join(work, 'updates.json'), EZREPO_WORK: work, PATH: work, RENOVATE_TOKEN: 'secret' },
      }).on('close', done),
    );
    return JSON.parse(readFileSync(join(work, 'result.json'), 'utf8')) as object;
  }

  /** Return the merge requests that reached the provider. */
  function merges(): string[] {
    return requests.filter(({ line }) => line.startsWith('PUT')).map(({ body }) => body);
  }

  it('merges the expected commit after all checks passed', async () => {
    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual({ outcome: 'SUCCEEDED' });
    expect(merges().map((body) => JSON.parse(body) as object)).toEqual([{ merge_method: 'squash', sha: headSha }]);
  });

  it('does not merge a changed head commit', async () => {
    state.pullRequest.head.sha = 'b'.repeat(40);

    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual({ errorCode: 'HEAD_CHANGED', outcome: 'FAILED' });
    expect(merges()).toEqual([]);
  });

  it('reports a head commit that changes during the merge', async () => {
    state.mergeStatus = 409;

    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual({ errorCode: 'HEAD_CHANGED', outcome: 'FAILED' });
  });

  it.each([
    ['a check failed', [success, { conclusion: 'failure', status: 'completed' }], { state: 'pending', total_count: 0 }],
    [
      'a check is running',
      [success, { conclusion: null, status: 'in_progress' }],
      { state: 'pending', total_count: 0 },
    ],
    ['a commit status is pending', [success], { state: 'pending', total_count: 1 }],
    ['there are no checks', [], { state: 'pending', total_count: 0 }],
  ])('does not merge when %s', async (_, checkRuns, status) => {
    Object.assign(state, { checkRuns, status });

    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual({ errorCode: 'CHECKS_NOT_PASSED', outcome: 'FAILED' });
    expect(merges()).toEqual([]);
  });

  it.each([
    ['success', { outcome: 'SUCCEEDED' }],
    ['failure', { errorCode: 'CHECKS_NOT_PASSED', outcome: 'FAILED' }],
  ])('uses workflow runs with the conclusion %s when the token cannot read checks', async (conclusion, result) => {
    Object.assign(state, { checkRuns: null, workflowRuns: [{ conclusion, status: 'completed' }] });

    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual(result);
  });

  it('treats a pull request that is already merged as success', async () => {
    Object.assign(state.pullRequest, { merged: true, state: 'closed' });

    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual({ outcome: 'SUCCEEDED' });
    expect(merges()).toEqual([]);
  });

  it('merges only pull requests from the branch of the job', async () => {
    state.pullRequest.head.ref = 'feature/other';

    await expect(runJob({ kind: 'MERGE' })).resolves.toEqual({ errorCode: 'NOT_ALLOWED', outcome: 'FAILED' });
    expect(merges()).toEqual([]);
  });

  it('refuses a repository outside the allowlist without a request', async () => {
    const result = await runJob({ kind: 'APPLY' }, 'owner/other');

    expect(result).toEqual({ errorCode: 'NOT_ALLOWED', outcome: 'FAILED' });
    expect(requests).toEqual([]);
  });

  it('refuses a repair rule that is not configured', async () => {
    const result = await runJob({ kind: 'REPAIR', repairRule: 'format' });

    expect(result).toEqual({ errorCode: 'NOT_ALLOWED', outcome: 'FAILED' });
  });

  it('reuses the pull request of an interrupted job', async () => {
    await expect(runJob({ kind: 'APPLY' })).resolves.toEqual({
      headSha,
      outcome: 'SUCCEEDED',
      pullRequestNumber: 12,
    });
  });
});
