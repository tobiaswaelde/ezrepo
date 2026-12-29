import { execFileSync, spawn } from 'node:child_process';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const integration = resolve(process.cwd(), '../../integrations/n8n');
const labelTask = { addLabel: 'ezrepo-approved', itemKind: 'ISSUE', kind: 'LABEL', number: 12, removeLabel: null };
const mergeTask = {
  expectedHeadSha: 'a'.repeat(40),
  expectedTargetBranch: 'main',
  itemKind: 'PULL_REQUEST',
  kind: 'MERGE',
  number: 12,
};
const succeeded = { errorCode: null, outcome: 'SUCCEEDED' };

describe('runner script for work items', () => {
  let checks: { conclusion: string | null; status: string }[] | null;
  let commitStatus: { state: string; total_count: number };
  let directory: string;
  let itemLabels: string[];
  let itemStatus: number;
  let mergeRequests: object[];
  let mergeStatus: number;
  let pull: { base: object; head: object; mergeable: boolean | null; merged: boolean; state: string };
  let pullRequest: boolean;
  let repositoryLabels: string[];
  let server: Server;
  let writes: string[];

  beforeEach(async () => {
    checks = [{ conclusion: 'success', status: 'completed' }];
    commitStatus = { state: 'pending', total_count: 0 };
    itemLabels = ['bug'];
    itemStatus = 200;
    mergeRequests = [];
    mergeStatus = 200;
    pull = { base: { ref: 'main' }, head: { sha: 'a'.repeat(40) }, mergeable: true, merged: false, state: 'open' };
    pullRequest = false;
    repositoryLabels = ['bug'];
    writes = [];
    server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk: Buffer) => (body += chunk.toString()));
      request.on('end', () => {
        const path = decodeURIComponent(request.url!).replace('/repos/owner/repository/', '');
        if (request.method !== 'GET') writes.push(`${request.method} ${path}`);
        const [status, answer] = respondLikeGitHub(request.method!, path, body);
        response.writeHead(status, { location: '/repos/owner/other/issues/1' });
        response.end(JSON.stringify(answer));
      });
    });
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
    directory = mkdtempSync(join(tmpdir(), 'ezrepo-work-item-'));
  });

  afterEach(async () => {
    await new Promise((done) => server.close(done));
    rmSync(directory, { force: true, recursive: true });
  });

  /** Answer like the GitHub REST API, which compares label names without their case. */
  function respondLikeGitHub(method: string, path: string, body: string): [number, unknown] {
    const equals = (name: string) => (other: string) => name.toLowerCase() === other.toLowerCase();
    const input = (body ? JSON.parse(body) : {}) as { labels: string[]; name: string };
    if (method === 'GET' && path === 'issues/12')
      return [itemStatus, { labels: itemLabels.map((name) => ({ name })), ...(pullRequest && { pull_request: {} }) }];
    if (path === 'pulls/12') return [200, pull];
    if (path === 'pulls/12/merge') {
      mergeRequests.push(input);
      if (mergeStatus === 200) pull.merged = true;
      return [mergeStatus, {}];
    }
    if (path.includes('/check-runs?')) return checks ? [200, { check_runs: checks }] : [403, {}];
    if (path.startsWith('actions/runs?'))
      return [200, { workflow_runs: [{ conclusion: 'success', status: 'completed' }] }];
    if (path.endsWith('/status')) return [200, commitStatus];
    if (method === 'GET') return [repositoryLabels.some(equals(path.replace('labels/', ''))) ? 200 : 404, {}];
    if (path === 'labels') {
      repositoryLabels.push(input.name);
      return [201, {}];
    }
    if (method === 'DELETE') {
      const name = path.replace('issues/12/labels/', '');
      const found = itemLabels.some(equals(name));
      itemLabels = itemLabels.filter((label) => !equals(name)(label));
      return [found ? 200 : 404, []];
    }
    itemLabels.push(...input.labels);
    return [200, []];
  }

  /** Run the script for one task and return its result. */
  async function perform(task: object, settings: object = { kinds: ['LABEL'] }, name = 'owner/repository') {
    const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const allowlist = join(directory, 'work-items.json');
    writeFileSync(allowlist, JSON.stringify({ 'owner/repository': { endpoint, ...settings } }));
    const encoded = Buffer.from(JSON.stringify({ ...labelTask, ...task })).toString('base64');
    const child = spawn(process.execPath, [join(integration, 'work-item.mjs'), name, encoded], {
      env: { EZREPO_WORK_ITEMS: allowlist, WORK_ITEM_TOKEN: 'secret-token' },
    });
    let output = '';
    let errors = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.stderr.on('data', (chunk: Buffer) => (errors += chunk.toString()));
    const code = await new Promise((done) => child.on('close', done));
    expect(output + errors).not.toContain('secret-token');
    return code === 0 ? (JSON.parse(output) as object) : null;
  }

  it('creates a missing label, removes the previous one, and keeps the others', async () => {
    itemLabels = ['bug', 'ezrepo-new'];
    expect(await perform({ removeLabel: 'ezrepo-new' })).toEqual(succeeded);
    expect(itemLabels).toEqual(['bug', 'ezrepo-approved']);
    expect(writes).toEqual(['POST labels', 'DELETE issues/12/labels/ezrepo-new', 'POST issues/12/labels']);
  });

  it('changes nothing when a task is repeated', async () => {
    const task = { removeLabel: 'ezrepo-new' };
    itemLabels = ['ezrepo-new'];
    await perform(task);
    writes = [];
    expect(await perform(task)).toEqual(succeeded);
    expect(writes).toEqual([]);
    expect(itemLabels).toEqual(['ezrepo-approved']);
  });

  it('uses an existing label and removes a label without a successor', async () => {
    repositoryLabels.push('EzRepo-Approved');
    expect(await perform({})).toEqual(succeeded);
    expect(await perform({ addLabel: null, removeLabel: 'ezrepo-approved' })).toEqual(succeeded);
    expect(itemLabels).toEqual(['bug']);
    expect(writes).toEqual(['POST issues/12/labels', 'DELETE issues/12/labels/ezrepo-approved']);
  });

  it('labels a pull request', async () => {
    pullRequest = true;
    expect(await perform({ itemKind: 'PULL_REQUEST' })).toEqual(succeeded);
    expect(itemLabels).toContain('ezrepo-approved');
  });

  it('accepts a configured prefix', async () => {
    const settings = { kinds: ['LABEL'], labelPrefixes: ['status: '] };
    expect(await perform({ addLabel: 'status: 100% done' }, settings)).toEqual(succeeded);
    expect(itemLabels).toContain('status: 100% done');
  });

  it.each<[string, object, { name?: string; settings?: object }]>([
    ['a label without the prefix', { addLabel: 'deploy' }, {}],
    ['the removal of a label without the prefix', { removeLabel: 'bug' }, {}],
    ['another kind', { kind: 'MERGE' }, {}],
    ['another kind of item', { itemKind: 'PULL_REQUEST' }, {}],
    ['a path instead of a number', { number: '../../other' }, {}],
    ['a kind that the host does not allow', {}, { settings: { kinds: [] } }],
    ['an unknown repository', {}, { name: 'owner/other' }],
    ['a name of an object property as repository', {}, { name: 'constructor' }],
  ])('refuses %s', async (_, task, { name, settings }) => {
    expect(await perform(task, settings, name)).toEqual({ errorCode: 'NOT_ALLOWED', outcome: 'FAILED' });
    expect(writes).toEqual([]);
  });

  it('does not follow an issue into another repository', async () => {
    itemStatus = 301;
    expect(await perform({})).toEqual({ errorCode: 'INTERNAL', outcome: 'FAILED' });
    expect(writes).toEqual([]);
  });

  it('reports no result while the provider is not available', async () => {
    itemStatus = 503;
    expect(await perform({})).toBeNull();
  });

  describe('merge', () => {
    const merge = (task: object = {}, settings: object = {}) =>
      perform({ ...mergeTask, ...task }, { kinds: ['MERGE'], ...settings });

    beforeEach(() => (pullRequest = true));

    it('merges exactly the approved commit and changes nothing when repeated', async () => {
      expect(await merge()).toEqual(succeeded);
      expect(await merge()).toEqual(succeeded);
      expect(mergeRequests).toEqual([{ merge_method: 'squash', sha: 'a'.repeat(40) }]);
      expect(writes).toEqual(['PUT pulls/12/merge']);
    });

    it('uses the configured method and accepts skipped checks and a passed commit status', async () => {
      checks = [{ conclusion: 'skipped', status: 'completed' }];
      commitStatus = { state: 'success', total_count: 1 };
      expect(await merge({}, { mergeMethod: 'rebase' })).toEqual(succeeded);
      expect(mergeRequests).toEqual([{ merge_method: 'rebase', sha: 'a'.repeat(40) }]);
    });

    it('reads the workflow runs when the token cannot read checks', async () => {
      checks = null;
      expect(await merge()).toEqual(succeeded);
    });

    it.each<[string, string, () => unknown]>([
      ['a changed commit', 'HEAD_CHANGED', () => (pull.head = { sha: 'b'.repeat(40) })],
      ['a changed target branch', 'TARGET_CHANGED', () => (pull.base = { ref: 'release' })],
      ['a conflict', 'CONFLICT', () => (pull.mergeable = false)],
      ['a closed pull request', 'INTERNAL', () => (pull.state = 'closed')],
      ['a commit without checks', 'CHECKS_NOT_PASSED', () => (checks = [])],
      ['only skipped checks', 'CHECKS_NOT_PASSED', () => (checks = [{ conclusion: 'skipped', status: 'completed' }])],
      ['a running check', 'CHECKS_NOT_PASSED', () => checks!.push({ conclusion: null, status: 'in_progress' })],
      ['a failed check', 'CHECKS_NOT_PASSED', () => checks!.push({ conclusion: 'failure', status: 'completed' })],
      ['a failed status', 'CHECKS_NOT_PASSED', () => (commitStatus = { state: 'failure', total_count: 1 })],
      ['an issue', 'NOT_ALLOWED', () => (pullRequest = false)],
    ])('does not merge %s', async (_, errorCode, change) => {
      change();
      expect(await merge()).toEqual({ errorCode, outcome: 'FAILED' });
      expect(writes).toEqual([]);
    });

    it.each([
      [405, 'CHECKS_NOT_PASSED'],
      [409, 'HEAD_CHANGED'],
      [403, 'INTERNAL'],
    ])('reports a merge that the provider refuses with %s', async (status, errorCode) => {
      mergeStatus = status;
      expect(await merge()).toEqual({ errorCode, outcome: 'FAILED' });
    });

    it('refuses a task without a valid commit or target branch', async () => {
      const refused = { errorCode: 'NOT_ALLOWED', outcome: 'FAILED' };
      expect(await merge({ expectedHeadSha: '../main' })).toEqual(refused);
      expect(await merge({ expectedTargetBranch: null })).toEqual(refused);
      expect(writes).toEqual([]);
    });
  });

  it('starts the container with the token in the environment and refuses unsafe arguments', () => {
    writeFileSync(join(directory, 'docker'), '#!/bin/sh\necho "$WORK_ITEM_TOKEN" >&2\nprintf "%s\\n" "$@"\n');
    chmodSync(join(directory, 'docker'), 0o755);
    writeFileSync(join(directory, 'work-item-token'), 'secret-token\n');
    const start = (...args: string[]) =>
      execFileSync('bash', [join(integration, 'work-item.sh'), ...args], {
        encoding: 'utf8',
        env: { EZREPO_RUNNER_HOME: directory, PATH: `${directory}:${process.env.PATH}` },
        stdio: 'pipe',
      });

    const output = start('owner/repository', 'e30=');
    expect(output).toContain('/runner/work-item.mjs\nowner/repository\ne30=\n');
    expect(output).not.toContain('secret-token');
    expect(() => start('owner/repository; id', 'e30=')).toThrow('Usage');
    expect(() => start('owner/repository', '$(id)')).toThrow('Usage');
  });
});

describe.each([
  ['labels.json', 'LABEL'],
  ['merge.json', 'MERGE'],
])('n8n workflow %s', (file, kind) => {
  const workflow = JSON.parse(readFileSync(join(integration, file), 'utf8')) as {
    nodes: { credentials?: unknown; name: string; parameters: { jsCode?: string; jsonBody?: string } }[];
  };
  const task = { id: '0b8e0a52-54f3-4c57-9c8b-3f6f5f7a9d10', leaseId: 'lease', repositoryId: 'repository-id' };

  /** Run the script of one Code node with the supplied input and outputs of earlier nodes. */
  function runCode(name: string, input: object, outputs: Record<string, object>): object[] {
    const code = workflow.nodes.find((node) => node.name === name)!.parameters.jsCode!;
    const wrap = (json: object) => ({ all: () => [{ json }], first: () => ({ json }) });
    // The script comes from this repository and runs in n8n without imports.
    const execute = new Function('$input', '$', code) as (input: unknown, node: (name: string) => unknown) => object[];
    return execute(wrap(input), (node) => wrap(outputs[node]!));
  }

  /** Prepare a claimed task for a workflow that allows one repository. */
  function prepare(response: object, repository: object = {}): object[] {
    return runCode('Prepare task', response, {
      'List assigned repositories': {
        id: 'repository-id',
        name: 'repository',
        owner: 'owner',
        providerType: 'GITHUB',
        ...repository,
      },
      Settings: { repositories: ['owner/repository'] },
    });
  }

  it('passes only tasks of allowed GitHub repositories to the host', () => {
    const encodedTask = Buffer.from(JSON.stringify(task)).toString('base64');
    expect(prepare({ body: task, statusCode: 200 })).toEqual([
      { json: expect.objectContaining({ allowed: true, encodedTask, repository: 'owner/repository' }) as object },
    ]);
    const refused = { allowed: false, result: { errorCode: 'NOT_ALLOWED', leaseId: 'lease', outcome: 'FAILED' } };
    for (const repository of [{ name: 'other' }, { providerType: 'GITLAB' }])
      expect(prepare({ body: task, statusCode: 200 }, repository)).toEqual([
        { json: expect.objectContaining(refused) as object },
      ]);
    expect(prepare({ body: '', statusCode: 204 })).toEqual([]);
    expect(() => prepare({ body: { ...task, id: "'; id" }, statusCode: 200 })).toThrow('not valid');
  });

  it('reports only the known fields and nothing without a result', () => {
    const outputs = { 'Prepare task': { leaseId: 'lease' } };
    const stdout = JSON.stringify({ errorCode: null, log: 'secret', outcome: 'SUCCEEDED' });
    expect(runCode('Read result', { code: 0, stdout }, outputs)).toEqual([
      { json: { result: { errorCode: null, leaseId: 'lease', outcome: 'SUCCEEDED' } } },
    ]);
    expect(() => runCode('Read result', { code: 1, stderr: 'not available' }, outputs)).toThrow('not available');
  });

  it('claims only its own kind of task and contains no credentials', () => {
    const claim = workflow.nodes.find(({ name }) => name === 'Claim task')!;
    expect(claim.parameters.jsonBody).toContain(`{ kinds: ["${kind}"] }`);
    expect(workflow.nodes.filter((node) => node.credentials)).toEqual([]);
  });
});
