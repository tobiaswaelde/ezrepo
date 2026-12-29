import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { User, WorkItemState, WorkItemTaskKind } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import type { ApiTokenPermission } from '../api-tokens/api-token-permissions.js';
import { ApiTokenService } from '../api-tokens/api-token.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { WorkItemProgressService } from '../work-item-workflow/work-item-progress.service.js';
import { WorkItemTransitionService } from '../work-item-workflow/work-item-transition.service.js';
import type { WorkItemTaskDto } from './dto/work-item-task.dto.js';
import { createRunnerWithToken } from './runner-token.fixture.js';

const allKinds: WorkItemTaskKind[] = ['LABEL', 'MERGE', 'PLAN', 'IMPLEMENT'];

describe('work item tasks integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fixture: UpdateRequestFixture;
  let baseUrl: string;
  let repositoryId: string;
  let admin: User;
  let runner: { id: string; token: string };
  let token: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1/runner/work-item-tasks`;
    prisma = app.get(PrismaService);
    fixture = new UpdateRequestFixture(prisma);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    repositoryId = (
      await fixture.createRepository('first', { labelsEnabledAt: new Date(), mergesEnabledAt: new Date() })
    ).id;
    admin = await fixture.createUser('admin', 'SYSTEM_ADMIN');
    await prisma.runnerRepository.deleteMany();
    runner = await createRunnerWithToken(prisma, 'n8n', [repositoryId]);
    token = await issueToken(['runner:labels', 'runner:merge', 'runner:agent']);
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Create an API token for a runner. */
  async function issueToken(
    permissions: ApiTokenPermission[],
    runnerId = runner.id,
    repositoryIds: string[] = [],
  ): Promise<string> {
    const created = await app.get(ApiTokenService).create(admin, {
      allRepositories: repositoryIds.length === 0,
      name: 'Test',
      permissions,
      repositoryIds,
      runnerId,
    });
    return created.token;
  }

  /** Create an approved issue with one available task and return the item. */
  async function createTask(kind: WorkItemTaskKind, state: WorkItemState = 'APPROVED'): Promise<string> {
    const number = String((await prisma.issue.count()) + 1);
    const now = new Date();
    const issue = await prisma.issue.create({
      data: {
        number,
        providerCreatedAt: now,
        providerIssueId: number,
        providerUpdatedAt: now,
        repositoryId,
        state: 'OPEN',
        title: 'Title',
        url: `https://github.test/issues/${number}`,
      },
    });
    const item = await prisma.workItem.create({
      data: {
        decisions: { create: { fingerprint: 'a'.repeat(64), kind: 'APPROVE', userId: admin.id, username: 'admin' } },
        issueId: issue.id,
        kind: 'ISSUE',
        repositoryId,
        state,
        tasks: {
          create: {
            key: randomUUID(),
            kind,
            payload: kind === 'LABEL' ? { addLabel: 'ezrepo-approved' } : {},
          },
        },
      },
    });
    if (kind === 'MERGE') {
      const { id } = await prisma.workItemDecision.findFirstOrThrow({ where: { workItemId: item.id } });
      await prisma.workItemTask.updateMany({
        data: { decisionId: id, payload: { expectedHeadSha: 'a'.repeat(40), expectedTargetBranch: 'main' } },
        where: { workItemId: item.id },
      });
    }
    return item.id;
  }

  /** Send one runner request. */
  function send(path: string, body: object, bearer = token): Promise<Response> {
    return fetch(`${baseUrl}${path}`, {
      body: JSON.stringify(body),
      headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
      method: 'POST',
    });
  }

  /** Claim one task that must be available. */
  async function claim(kinds = allKinds): Promise<WorkItemTaskDto> {
    const response = await send('/claim', { kinds });
    expect(response.status).toBe(200);
    return (await response.json()) as WorkItemTaskDto;
  }

  /** Report a result for a claimed task and return the response status. */
  async function finish(task: WorkItemTaskDto, result: object, bearer = token): Promise<number> {
    return (await send(`/${task.id}/result`, { leaseId: task.leaseId, ...result }, bearer)).status;
  }

  /** Send a heartbeat for a claimed task and return the response status. */
  async function heartbeat(task: WorkItemTaskDto, bearer = token): Promise<number> {
    return (await send(`/${task.id}/heartbeat`, { leaseId: task.leaseId }, bearer)).status;
  }

  it('leases the oldest task of the requested kinds with data only', async () => {
    await createTask('PLAN');
    await createTask('LABEL');
    await createTask('LABEL');

    expect(await claim(['LABEL'])).toEqual({
      addLabel: 'ezrepo-approved',
      id: expect.any(String) as string,
      itemKind: 'ISSUE',
      kind: 'LABEL',
      leaseExpiresAt: expect.any(String) as string,
      leaseId: expect.any(String) as string,
      number: 2,
      removeLabel: null,
      repositoryId,
    });
  });

  it('never gives the same task to parallel claims', async () => {
    for (let index = 0; index < 3; index += 1) await createTask('LABEL');

    const responses = await Promise.all(Array.from({ length: 8 }, () => send('/claim', { kinds: ['LABEL'] })));
    const ids = await Promise.all(
      responses
        .filter(({ status }) => status === 200)
        .map(async (response) => ((await response.json()) as WorkItemTaskDto).id),
    );
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    for (let index = ids.length; index < 3; index += 1) await claim();
    expect((await send('/claim', { kinds: allKinds })).status).toBe(204);
    expect(await prisma.workItemTask.count({ where: { attempt: 1, status: 'LEASED' } })).toBe(3);
  });

  it.each(['LABEL', 'MERGE'] as const)('offers a %s task again after its lease expired', async (kind) => {
    await createTask(kind);
    const first = await claim();
    expect(await heartbeat(first)).toBe(204);
    await prisma.workItemTask.updateMany({ data: { leaseExpiresAt: new Date(0) } });
    await app.get(WorkItemProgressService).failExpiredAgentTasks();

    expect(await heartbeat(first)).toBe(409);
    expect(await finish(first, { outcome: 'SUCCEEDED' })).toBe(409);
    const second = await claim();
    expect(second.id).toBe(first.id);
    expect(second.leaseId).not.toBe(first.leaseId);
    expect(await finish(first, { outcome: 'SUCCEEDED' })).toBe(409);
    expect(await finish(second, { outcome: 'SUCCEEDED' })).toBe(204);
  });

  it.each([
    ['PLAN', 'APPROVED'],
    ['IMPLEMENT', 'IN_PROGRESS'],
  ] as const)('fails an expired %s task instead of leasing it twice', async (kind, state) => {
    const id = await createTask(kind, state);
    const task = await claim();
    await prisma.workItemTask.updateMany({ data: { leaseExpiresAt: new Date(0) } });

    expect((await send('/claim', { kinds: allKinds })).status).toBe(204);
    await app.get(WorkItemProgressService).failExpiredAgentTasks();
    expect(await prisma.workItemTask.findUnique({ where: { id: task.id } })).toMatchObject({
      attempt: 1,
      errorCode: 'TIME_LIMIT',
      status: 'FAILED',
    });
    expect(await prisma.workItem.findUnique({ where: { id } })).toMatchObject({ announcedAt: null, state: 'FAILED' });
    expect((await send('/claim', { kinds: ['PLAN', 'IMPLEMENT'] })).status).toBe(204);
  });

  it('cancels tasks except labels when the item leaves its status', async () => {
    const id = await createTask('PLAN');
    await prisma.workItem.update({ data: { appliedLabel: 'ezrepo-approved' }, where: { id } });
    const task = await claim(['PLAN']);

    const transitions = app.get(WorkItemTransitionService);
    await prisma.$transaction(async (transaction) => {
      const item = await transitions.lock(transaction, id);
      await transitions.apply(transaction, item!, { type: 'WITHDRAW' }, {});
    });

    expect(await heartbeat(task)).toBe(409);
    expect(await finish(task, { outcome: 'SUCCEEDED' })).toBe(409);
    expect(await prisma.workItem.findUnique({ where: { id } })).toMatchObject({ state: 'NEW' });
    expect(await claim()).toMatchObject({ addLabel: null, kind: 'LABEL', removeLabel: 'ezrepo-approved' });
  });

  it('stores a repeated result once', async () => {
    const id = await createTask('MERGE');
    const task = await claim();
    const result = { errorCode: 'CONFLICT', outcome: 'FAILED' };

    expect(await finish(task, result)).toBe(204);
    const stored = await prisma.workItemTask.findUniqueOrThrow({ where: { id: task.id } });
    expect(stored).toMatchObject({ errorCode: 'CONFLICT', leaseExpiresAt: null, status: 'FAILED' });
    expect(await finish(task, result)).toBe(204);
    expect(await prisma.workItemTask.findUniqueOrThrow({ where: { id: task.id } })).toEqual(stored);
    expect(
      await prisma.workItemTransition.count({ where: { reason: 'CONFLICT', toState: 'FAILED', workItemId: id } }),
    ).toBe(1);
  });

  it('describes a merge with the approved commit and target branch', async () => {
    const id = await createTask('MERGE');
    const task = await claim(['MERGE']);
    expect(task).toMatchObject({ expectedHeadSha: 'a'.repeat(40), expectedTargetBranch: 'main', kind: 'MERGE' });
    expect(await finish(task, { outcome: 'SUCCEEDED' })).toBe(204);
    // Only the synchronization confirms the merge.
    expect(await prisma.workItem.findUnique({ where: { id } })).toMatchObject({ state: 'APPROVED' });
  });

  it.each([null, 'later'])('offers no merge after its activation changed to %s', async (activation) => {
    await createTask('MERGE');
    const mergesEnabledAt = activation && new Date(Date.now() + 1_000);
    await prisma.repository.update({ data: { mergesEnabledAt }, where: { id: repositoryId } });
    expect((await send('/claim', { kinds: ['MERGE'] })).status).toBe(204);
  });

  it('keeps the status of an item whose label could not be changed', async () => {
    const id = await createTask('LABEL');
    expect(await finish(await claim(), { errorCode: 'NOT_ALLOWED', outcome: 'FAILED' })).toBe(204);
    expect(await prisma.workItem.findUnique({ where: { id } })).toMatchObject({ state: 'APPROVED' });
  });

  it.each([
    ['a free-form log', { errorCode: 'INTERNAL', log: 'secret', outcome: 'FAILED' }],
    ['an unknown error code', { errorCode: 'token abc', outcome: 'FAILED' }],
    ['a failure without a code', { outcome: 'FAILED' }],
    ['a success with a code', { errorCode: 'INTERNAL', outcome: 'SUCCEEDED' }],
  ])('rejects %s', async (_, result) => {
    await createTask('LABEL');
    expect(await finish(await claim(), result)).toBe(400);
    expect(await prisma.workItemTask.count({ where: { status: 'LEASED' } })).toBe(1);
  });

  it.each([{}, { kinds: [] }, { kinds: ['APPLY'] }, { kinds: ['LABEL'], repositoryId: randomUUID() }])(
    'rejects the claim %j',
    async (body) => {
      expect((await send('/claim', body)).status).toBe(400);
    },
  );

  it('limits a token to the kinds of its permissions', async () => {
    await createTask('PLAN');
    const task = await claim();
    const labels = await issueToken(['runner:labels']);

    expect((await send('/claim', { kinds: ['LABEL'] }, labels)).status).toBe(204);
    expect((await send('/claim', { kinds: ['LABEL', 'MERGE'] }, labels)).status).toBe(403);
    expect(await heartbeat(task, labels)).toBe(404);
    expect(await finish(task, { outcome: 'SUCCEEDED' }, labels)).toBe(404);
  });

  it('hides tasks of other runners and of repositories outside the token', async () => {
    const second = await fixture.createRepository('second');
    const { runnerId: otherRunnerId } = await prisma.runnerRepository.update({
      data: {},
      where: { repositoryId: (await fixture.createRepository('third')).id },
    });
    await prisma.runnerRepository.update({ data: { runnerId: runner.id }, where: { repositoryId: second.id } });
    await createTask('LABEL');
    const task = await claim();
    await createTask('LABEL');

    for (const foreign of [
      await issueToken(['runner:labels'], otherRunnerId),
      await issueToken(['runner:labels'], runner.id, [second.id]),
    ]) {
      expect((await send('/claim', { kinds: ['LABEL'] }, foreign)).status).toBe(204);
      expect(await heartbeat(task, foreign)).toBe(404);
      expect(await finish(task, { outcome: 'SUCCEEDED' }, foreign)).toBe(404);
    }
    expect(await finish(task, { outcome: 'SUCCEEDED' })).toBe(204);
  });

  it('refuses runner tokens', async () => {
    expect((await send('/claim', { kinds: ['LABEL'] }, runner.token)).status).toBe(403);
  });

  it('withdraws approvals of users without access before it leases a merge', async () => {
    const id = await createTask('MERGE');
    const manager = await fixture.createUser('manager', 'MANAGER');
    await prisma.workItemDecision.updateMany({ data: { userId: manager.id } });

    expect((await send('/claim', { kinds: ['MERGE'] })).status).toBe(204);
    expect(await prisma.workItem.findUnique({ where: { id } })).toMatchObject({ state: 'NEW' });
  });

  it('offers no task of a disabled repository', async () => {
    await createTask('LABEL');
    await prisma.repository.update({ data: { enabled: false }, where: { id: repositoryId } });
    expect((await send('/claim', { kinds: ['LABEL'] })).status).toBe(204);
  });
});
