import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Read one exported workflow. */
function readWorkflow(name: string) {
  return JSON.parse(readFileSync(resolve(process.cwd(), '../../integrations/n8n', name), 'utf8')) as {
    nodes: { credentials?: unknown; id: string; name: string; parameters: { jsCode?: string; jsonBody?: string } }[];
  };
}

const workflow = readWorkflow('apply.json');
const job = {
  branchName: 'ezrepo/8c0f7f2e-3f0b-4a57-8a6e-0e8f0c5f2b11',
  id: '0b8e0a52-54f3-4c57-9c8b-3f6f5f7a9d10',
  leaseId: '5a0c9d1e-7b7e-4a52-a0b0-6c1d8f0e2a33',
  repositoryId: 'repository-id',
};

/** Run the script of one Code node with the supplied input and outputs of earlier nodes. */
function runCode(name: string, input: object, outputs: Record<string, object[]>): { json: Record<string, unknown> }[] {
  const code = workflow.nodes.find((node) => node.name === name)?.parameters.jsCode;
  const wrap = (items: object[]) => {
    const wrapped = items.map((json) => ({ json }));
    return { all: () => wrapped, first: () => wrapped[0] };
  };
  // The script comes from this repository and runs in n8n without imports.
  const execute = new Function('$input', '$', code!) as (
    input: unknown,
    node: (name: string) => unknown,
  ) => { json: Record<string, unknown> }[];
  return execute(wrap([input]), (node) => wrap(outputs[node]!));
}

/** Prepare a claimed job for a workflow that allows one repository. */
function prepare(response: object, name = 'repository') {
  return runCode('Prepare job', response, {
    'List assigned repositories': [{ id: 'repository-id', name, owner: 'owner' }],
    Settings: [{ repositories: ['owner/repository'] }],
  });
}

describe('n8n update workflow', () => {
  it('passes a job of an allowed repository to the host', () => {
    const [prepared] = prepare({ body: job, statusCode: 200 });

    expect(prepared!.json).toMatchObject({ allowed: true, jobId: job.id, repository: 'owner/repository' });
    expect(JSON.parse(Buffer.from(prepared!.json.encodedJob as string, 'base64').toString())).toEqual(job);
  });

  it('refuses a job of a repository outside the allowlist', () => {
    const [prepared] = prepare({ body: job, statusCode: 200 }, 'other');

    expect(prepared!.json).toMatchObject({
      allowed: false,
      result: { errorCode: 'NOT_ALLOWED', leaseId: job.leaseId, outcome: 'FAILED' },
    });
  });

  it('stops without a job and rejects an unsafe job ID', () => {
    expect(prepare({ body: '', statusCode: 204 })).toEqual([]);
    expect(() => prepare({ body: { ...job, id: "'; id" }, statusCode: 200 })).toThrow('not valid');
  });

  it('reports only the known fields of a finished job', () => {
    const outputs = { 'Prepare job': [{ leaseId: job.leaseId }] };
    const stdout = JSON.stringify({ log: 'secret', outcome: 'NO_CHANGE' });

    const [running] = runCode('Read status', { code: 0, stdout: '{"running":true}' }, outputs);
    const [finished] = runCode('Read status', { code: 0, stdout }, outputs);

    expect(running!.json).toEqual({ running: true });
    expect(JSON.parse(JSON.stringify(finished!.json))).toEqual({
      result: { leaseId: job.leaseId, outcome: 'NO_CHANGE' },
      running: false,
    });
  });

  it('reports nothing for an interrupted job', () => {
    const interrupted = { code: 4, stderr: 'The job was interrupted.', stdout: '' };

    expect(() => runCode('Read status', interrupted, {})).toThrow('interrupted');
  });

  it('contains no credentials', () => {
    expect(workflow.nodes.filter((node) => node.credentials)).toEqual([]);
  });

  it('matches the AI repair workflow, which claims only AI repairs', () => {
    const repair = readWorkflow('ai-repair.json');
    const claim = repair.nodes.find(({ name }) => name === 'Claim job')!;

    expect(JSON.parse(claim.parameters.jsonBody!)).toEqual({ kinds: ['AI_REPAIR'] });
    const others = (nodes: typeof repair.nodes) =>
      nodes.filter(({ name }) => name !== 'Claim job').map(({ name, parameters }) => ({ name, parameters }));
    expect(others(repair.nodes)).toEqual(others(workflow.nodes));
    expect(repair.nodes.filter((node) => node.credentials)).toEqual([]);
  });
});
