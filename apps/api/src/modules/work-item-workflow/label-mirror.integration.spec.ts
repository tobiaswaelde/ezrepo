import { Test, type TestingModule } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import type { RunnerAccess } from '../runners/runner-access.js';
import { WorkItemTasksService } from '../runners/work-item-tasks.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { WorkItemProgressService } from './work-item-progress.service.js';
import type { WorkItemEvent } from './work-item-state.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

describe('label mirror', () => {
  let module: TestingModule;
  let prisma: PrismaService;
  let tasks: WorkItemTasksService;
  let runner: RunnerAccess;
  let repositoryId: string;
  let itemId: string;

  beforeAll(async () => {
    module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    prisma = module.get(PrismaService);
    tasks = module.get(WorkItemTasksService);
    await prisma.onModuleInit();
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    const fixture = new UpdateRequestFixture(prisma);
    repositoryId = (await fixture.createRepository('app', { labelsEnabledAt: new Date() })).id;
    const { runnerId } = await prisma.runnerRepository.findUniqueOrThrow({ where: { repositoryId } });
    runner = { id: runnerId, permissions: ['runner:labels'], repositoryIds: [repositoryId] };
    itemId = await createIssue('7');
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await module.close();
  });

  /** Persist an issue as the synchronization does and return its item. */
  async function createIssue(number: string, baseline = false): Promise<string> {
    const now = new Date();
    return prisma.$transaction(async (transaction) => {
      const issue = await transaction.issue.create({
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
      await module.get(WorkItemProgressService).synchronizeIssue(transaction, issue, baseline);
      return (await transaction.workItem.findUniqueOrThrow({ where: { issueId: issue.id } })).id;
    });
  }

  /** Change the status of the item. */
  async function apply(type: Exclude<WorkItemEvent['type'], 'RETRY'>): Promise<void> {
    const transitions = module.get(WorkItemTransitionService);
    await prisma.$transaction(async (transaction) => {
      const item = await transitions.lock(transaction, itemId);
      expect(await transitions.apply(transaction, item!, { type }, {})).not.toBeNull();
    });
  }

  /** Store individual label names. */
  async function rename(statusLabels: Prisma.InputJsonObject): Promise<void> {
    await prisma.applicationSettings.upsert({
      create: { statusLabels },
      update: { statusLabels },
      where: { key: 'global' },
    });
  }

  /** Let the runner perform the next task and return its labels, or null without a task. */
  async function run(outcome: 'FAILED' | 'SUCCEEDED' = 'SUCCEEDED'): Promise<unknown> {
    const task = await tasks.claim(runner, ['LABEL']);
    if (!task) return null;
    const errorCode = outcome === 'FAILED' ? 'INTERNAL' : null;
    await tasks.finish(runner, task.id, { errorCode, leaseId: task.leaseId, outcome });
    return [task.addLabel, task.removeLabel];
  }

  it('sets the label of the new status and removes the previous one', async () => {
    expect(await run()).toBeNull();
    await apply('APPROVE');
    expect(await run()).toEqual(['ezrepo-approved', null]);
    await apply('PLAN_REPORTED');
    expect(await run()).toEqual(['ezrepo-planned', 'ezrepo-approved']);
    await apply('CONTENT_CHANGED');
    expect(await run()).toEqual([null, 'ezrepo-planned']);
    expect(await prisma.workItem.findUnique({ where: { id: itemId } })).toMatchObject({ appliedLabel: null });
  });

  it('replaces the previous label after its name changed', async () => {
    await apply('APPROVE');
    await run();
    await rename({ APPROVED: 'ezrepo-ready', NEW: 'ezrepo-new' });
    expect(await run()).toBeNull();
    await apply('WITHDRAW');
    expect(await run()).toEqual(['ezrepo-new', 'ezrepo-approved']);
    await apply('APPROVE');
    expect(await run()).toEqual(['ezrepo-ready', 'ezrepo-new']);
  });

  it('sets no label for an empty name', async () => {
    await rename({ APPROVED: '' });
    await apply('APPROVE');
    expect(await run()).toBeNull();
    await apply('PLAN_REPORTED');
    expect(await run()).toEqual(['ezrepo-planned', null]);
  });

  it('labels new items only with a configured name and after the first synchronization', async () => {
    await rename({ NEW: 'ezrepo-new' });
    await createIssue('8', true);
    expect(await run()).toBeNull();
    await createIssue('9');
    expect(await run()).toEqual(['ezrepo-new', null]);
  });

  it('combines several quick changes into one task', async () => {
    await apply('APPROVE');
    await apply('PLAN_REPORTED');
    await apply('APPROVE_PLAN');
    expect(await prisma.workItemTask.count({ where: { status: 'AVAILABLE' } })).toBe(1);
    expect(await run()).toEqual(['ezrepo-in-progress', null]);
    expect(await run()).toBeNull();

    await apply('WITHDRAW');
    await apply('APPROVE');
    await apply('PLAN_REPORTED');
    await apply('APPROVE_PLAN');
    expect(await run()).toBeNull();
  });

  it('waits for a running task, so that its label is removed again', async () => {
    await apply('APPROVE');
    const running = (await tasks.claim(runner, ['LABEL']))!;
    await apply('WITHDRAW');

    expect(await tasks.claim(runner, ['LABEL'])).toBeNull();
    await tasks.finish(runner, running.id, { leaseId: running.leaseId, outcome: 'SUCCEEDED' });
    expect(await run()).toEqual([null, 'ezrepo-approved']);
  });

  it('keeps the known label after a failed task', async () => {
    await apply('APPROVE');
    await run();
    await apply('PLAN_REPORTED');
    await run('FAILED');
    await apply('APPROVE_PLAN');
    expect(await run()).toEqual(['ezrepo-in-progress', 'ezrepo-approved']);
  });

  it('creates no task without activation, and offers none after a deactivation', async () => {
    await apply('APPROVE');
    await prisma.repository.update({ data: { labelsEnabledAt: null }, where: { id: repositoryId } });
    expect(await run()).toBeNull();
    await apply('PLAN_REPORTED');
    await prisma.repository.update({ data: { labelsEnabledAt: new Date() }, where: { id: repositoryId } });
    expect(await run()).toBeNull();
    await apply('APPROVE_PLAN');
    expect(await run()).toEqual(['ezrepo-in-progress', null]);
  });

  it('never derives a status from a label of the provider', async () => {
    const issue = await prisma.issue.findFirstOrThrow({ where: { workItem: { id: itemId } } });
    const label = await prisma.workItemLabel.create({
      data: { color: 'ffffff', name: 'ezrepo-approved', normalizedName: 'ezrepo-approved', repositoryId },
    });
    await prisma.issueLabel.create({ data: { issueId: issue.id, labelId: label.id } });
    await prisma.$transaction((transaction) =>
      module.get(WorkItemProgressService).synchronizeIssue(transaction, issue, false),
    );
    expect(await prisma.workItem.findUnique({ where: { id: itemId } })).toMatchObject({ state: 'NEW' });
  });
});
