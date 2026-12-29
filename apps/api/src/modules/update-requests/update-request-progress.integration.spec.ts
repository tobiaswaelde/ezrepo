import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import type { Prisma, UpdateRequestState, WorkflowRunStatus } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { evaluateChecks } from '../workflow-runs/commit-checks.js';
import { UpdateRequestProgressService } from './update-request-progress.service.js';
import { UpdateRequestFixture } from './update-request.fixture.js';

const oldHead = 'b'.repeat(40);
const newHead = 'c'.repeat(40);
const minute = 60_000;

describe('update request progress integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fixture: UpdateRequestFixture;
  let progress: UpdateRequestProgressService;
  let repositoryId: string;
  let userId: string;
  let updateId: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    fixture = new UpdateRequestFixture(prisma);
    progress = app.get(UpdateRequestProgressService);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    repositoryId = (await fixture.createRepository('first', { lastSyncAt: new Date() })).id;
    userId = (await fixture.createUser('admin', 'SYSTEM_ADMIN')).id;
    await prisma.runnerRepository.updateMany({ data: { repairRules: ['regenerate-lockfile', 'format'] } });
    updateId = (await fixture.createPackageUpdate(repositoryId, 'alpha')).id;
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Create a request with its synchronized pull request 7. */
  async function createRequest(
    request: Partial<Prisma.UpdateRequestUncheckedCreateInput> = {},
    pullRequest: { headSha?: string; statuses?: WorkflowRunStatus[] } | null = {},
  ): Promise<string> {
    const { id } = await prisma.updateRequest.create({
      data: {
        decisions: { create: { kind: 'APPLY', userId, username: 'admin' } },
        headSha: oldHead,
        items: {
          create: {
            activePackageUpdateId: updateId,
            fromVersion: '1.0.0',
            manager: 'npm',
            manifest: 'package.json',
            packageName: 'alpha',
            packageUpdateId: updateId,
            toVersion: '1.0.1',
            updateType: 'PATCH',
          },
        },
        pullRequestNumber: '7',
        repositoryId,
        state: 'CHECKING',
        stateChangedAt: new Date(Date.now() - 2 * minute),
        updateType: 'PATCH',
        ...request,
      },
    });
    if (pullRequest) {
      const pullRequestId = await fixture.createPullRequest(
        repositoryId,
        '7',
        pullRequest.headSha ?? oldHead,
        pullRequest.statuses ?? ['SUCCESS'],
      );
      await prisma.pullRequest.update({ data: { sourceBranch: `ezrepo/${id}` }, where: { id: pullRequestId } });
    }
    return id;
  }

  /** Advance all requests once and return the selected one. */
  async function advance(id: string) {
    await progress.advanceAll();
    return prisma.updateRequest.findUniqueOrThrow({
      include: { items: true, jobs: { orderBy: { createdAt: 'asc' } } },
      where: { id },
    });
  }

  it.each([
    [[], 'MISSING'],
    [['SUCCESS', 'SKIPPED'], 'PASSED'],
    [['SKIPPED'], 'PENDING'],
    [['SUCCESS', 'QUEUED'], 'PENDING'],
    [['SUCCESS', 'RUNNING'], 'PENDING'],
    [['SUCCESS', 'UNKNOWN'], 'PENDING'],
    [['RUNNING', 'FAILED'], 'FAILED'],
    [['SUCCESS', 'CANCELLED'], 'FAILED'],
  ] as Array<[WorkflowRunStatus[], string]>)('evaluates %j as %s', (statuses, expected) => {
    const runs = statuses.map((status) => ({ awaitingApproval: false, status, url: 'https://github.test/run' }));
    expect(evaluateChecks(runs).type).toBe(expected);
  });

  it('does not treat a run that waits for approval as passed', () => {
    expect(evaluateChecks([{ awaitingApproval: true, status: 'SUCCESS', url: '' }]).type).toBe('PENDING');
  });

  it.each([
    [{ updateType: 'PATCH' }, 'MERGING', [{ headSha: oldHead, kind: 'MERGE', status: 'AVAILABLE' }]],
    [{ updateType: 'MINOR' }, 'MERGING', [{ headSha: oldHead, kind: 'MERGE', status: 'AVAILABLE' }]],
    [{ updateType: 'MAJOR' }, 'AWAITING_MERGE', []],
    [{ aiAttempted: true, updateType: 'PATCH' }, 'AWAITING_MERGE', []],
  ] as Array<[Partial<Prisma.UpdateRequestUncheckedCreateInput>, UpdateRequestState, object[]]>)(
    'applies the merge policy to %j',
    async (request, state, jobs) => {
      expect(await advance(await createRequest(request))).toMatchObject({ jobs, state });
    },
  );

  it.each([['QUEUED'], ['RUNNING'], ['UNKNOWN']] as Array<[WorkflowRunStatus]>)(
    'waits for a %s check',
    async (status) => {
      const id = await createRequest({}, { statuses: ['SUCCESS', status] });
      expect(await advance(id)).toMatchObject({ jobs: [], state: 'CHECKING' });
    },
  );

  it('waits for a synchronization that started after the checks were created', async () => {
    const id = await createRequest();
    await prisma.repository.updateMany({ data: { lastSyncAt: new Date(Date.now() - 1.5 * minute) } });
    expect((await advance(id)).state).toBe('CHECKING');
  });

  it('asks for help when no check appears', async () => {
    const id = await createRequest({}, { statuses: [] });
    expect((await advance(id)).state).toBe('CHECKING');
    await prisma.updateRequest.update({ data: { stateChangedAt: new Date(Date.now() - 61 * minute) }, where: { id } });
    expect(await advance(id)).toMatchObject({ failureUrl: null, jobs: [], state: 'NEEDS_HELP' });
  });

  it('requests repair rules in order and asks for help when all were used', async () => {
    const id = await createRequest({}, { statuses: ['SUCCESS', 'FAILED'] });

    expect(await advance(id)).toMatchObject({
      failureUrl: 'https://github.test/runs/7-1',
      jobs: [{ headSha: oldHead, kind: 'REPAIR', repairRule: 'regenerate-lockfile', status: 'AVAILABLE' }],
      state: 'REPAIRING',
    });
    expect((await advance(id)).jobs).toHaveLength(1);

    const checkAgain = { state: 'CHECKING' as const, stateChangedAt: new Date(Date.now() - 2 * minute) };
    await prisma.updateJob.updateMany({ data: { status: 'NO_CHANGE' } });
    await prisma.updateRequest.update({ data: checkAgain, where: { id } });
    expect((await advance(id)).jobs).toMatchObject([
      { repairRule: 'regenerate-lockfile', status: 'NO_CHANGE' },
      { repairRule: 'format', status: 'AVAILABLE' },
    ]);

    await prisma.updateJob.updateMany({ data: { status: 'NO_CHANGE' } });
    await prisma.updateRequest.update({ data: checkAgain, where: { id } });
    expect(await advance(id)).toMatchObject({ failureUrl: 'https://github.test/runs/7-1', state: 'NEEDS_HELP' });
    expect(await prisma.updateJob.count()).toBe(2);
  });

  it('ends an AI repair whose runner disappeared without repeating it', async () => {
    const id = await createRequest({
      aiAttempted: true,
      jobs: {
        create: {
          headSha: oldHead,
          kind: 'AI_REPAIR',
          leaseExpiresAt: new Date(Date.now() + minute),
          status: 'LEASED',
        },
      },
      state: 'AI_REPAIRING',
    });
    expect((await advance(id)).state).toBe('AI_REPAIRING');

    await prisma.updateJob.updateMany({ data: { leaseExpiresAt: new Date(0) } });
    expect(await advance(id)).toMatchObject({
      jobs: [{ errorCode: 'TIME_LIMIT', kind: 'AI_REPAIR', status: 'FAILED' }],
      state: 'NEEDS_HELP',
    });
  });

  it('continues after a failed check passes on a rerun', async () => {
    const id = await createRequest({ failureUrl: 'https://github.test/run', state: 'NEEDS_HELP' });
    expect(await advance(id)).toMatchObject({ failureUrl: null, state: 'MERGING' });
  });

  it.each(['AWAITING_MERGE', 'MERGING', 'NEEDS_HELP', 'CHECKING'] as const)(
    'checks a new head commit from %s',
    async (state) => {
      const id = await createRequest({ state }, { headSha: newHead });
      if (state === 'MERGING')
        await prisma.updateJob.create({ data: { headSha: oldHead, kind: 'MERGE', updateRequestId: id } });

      const changed = await advance(id);

      expect(changed).toMatchObject({ headSha: newHead, state: 'CHECKING' });
      expect(changed.stateChangedAt.getTime()).toBeGreaterThan(Date.now() - minute);
      expect(changed.jobs.every(({ status }) => status === 'CANCELLED')).toBe(true);
    },
  );

  it('keeps the commit reported by the runner until the synchronization catches up', async () => {
    const id = await createRequest({ headSha: newHead }, { headSha: oldHead, statuses: ['FAILED'] });
    await prisma.updateJob.create({
      data: { headSha: oldHead, kind: 'REPAIR', repairRule: 'format', status: 'SUCCEEDED', updateRequestId: id },
    });
    expect(await advance(id)).toMatchObject({ headSha: newHead, state: 'CHECKING' });
  });

  it('does not repeat a merge that the runner refused because of a newer commit', async () => {
    const id = await createRequest();
    await prisma.updateJob.create({
      data: { errorCode: 'HEAD_CHANGED', headSha: oldHead, kind: 'MERGE', status: 'FAILED', updateRequestId: id },
    });
    expect((await advance(id)).state).toBe('CHECKING');
  });

  it.each(['CHECKING', 'REPAIRING', 'NEEDS_HELP', 'MERGING'] as const)(
    'records a merge and a closure from %s',
    async (state) => {
      const id = await createRequest({ state });
      await prisma.pullRequest.updateMany({ data: { state: 'MERGED' }, where: { number: '7' } });
      const merged = await advance(id);
      expect(merged).toMatchObject({ items: [{ activePackageUpdateId: null }], state: 'COMPLETED' });
      expect(merged.finishedAt).toBeInstanceOf(Date);
      expect((await prisma.packageUpdate.findUniqueOrThrow({ where: { id: updateId } })).state).toBe('GONE');

      await prisma.updateRequest.update({ data: { finishedAt: null, state }, where: { id } });
      await prisma.pullRequest.updateMany({ data: { state: 'CLOSED' }, where: { number: '7' } });
      expect(await advance(id)).toMatchObject({ cancelReason: 'PULL_REQUEST_CLOSED', state: 'CANCELLED' });
    },
  );

  it('ignores a pull request of another branch', async () => {
    const id = await createRequest();
    await prisma.pullRequest.updateMany({ data: { sourceBranch: 'other', state: 'MERGED' } });
    expect((await advance(id)).state).toBe('CHECKING');
  });

  it('queues at most one targeted synchronization every five minutes', async () => {
    await createRequest({}, null);
    await progress.advanceAll();
    expect(await prisma.repositorySyncRequest.count()).toBe(0);

    await prisma.repository.updateMany({ data: { lastSyncAt: new Date(Date.now() - 6 * minute) } });
    await progress.advanceAll();
    const queued = await prisma.repositorySyncRequest.findMany();
    expect(queued).toMatchObject([
      { status: 'PENDING', syncAlerts: false, syncIssues: false, syncPullRequests: true, syncWorkflows: true },
    ]);
    await progress.advanceAll();
    expect(await prisma.repositorySyncRequest.findMany()).toEqual(queued);
  });
});
