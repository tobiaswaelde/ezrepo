import type { WorkItem } from '../../generated/prisma/client.js';
import { WorkflowRunRetentionService } from '../../jobs/workflow-run-retention.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import type { ProviderAdapter, ProviderIssue, ProviderPullRequest } from '../providers/provider-adapter.js';
import { WorkItemSyncService } from '../providers/work-item-sync.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { LabelMirrorService } from './label-mirror.service.js';
import { fingerprintWorkItem } from './work-item-fingerprint.js';
import { WorkItemProgressService } from './work-item-progress.service.js';
import { WorkItemTransitionService } from './work-item-transition.service.js';

describe('work items during the provider synchronization', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);
  const fixture = new UpdateRequestFixture(prisma);
  const transitions = new WorkItemTransitionService(new LabelMirrorService());
  const progress = new WorkItemProgressService(prisma, transitions);
  const notifications = { emitIssueEvent: jest.fn(), emitPullRequestEvent: jest.fn() };
  const synchronization = new WorkItemSyncService(prisma, notifications as never, progress);
  let repositoryId: string;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => {
    await database.cleanup();
    repositoryId = (await fixture.createRepository('app')).id;
    await prisma.pullRequest.deleteMany();
  });
  afterAll(async () => {
    await database.cleanup();
    await prisma.$disconnect();
  });

  const createdAt = new Date('2026-01-01T00:00:00.000Z');
  const shared = {
    assignees: [],
    author: null,
    body: 'Description',
    closedAt: null,
    labels: [],
    number: '7',
    providerCreatedAt: createdAt,
    providerUpdatedAt: createdAt,
    title: 'Title',
    url: 'https://github.test/7',
  };

  /** Synchronize one issue and return its work item. */
  async function syncIssue(overrides: Partial<ProviderIssue> = {}): Promise<WorkItem | null> {
    const issue: ProviderIssue = { ...shared, milestone: null, providerIssueId: '7', state: 'OPEN', ...overrides };
    await sync({ listIssues: () => Promise.resolve([issue]) }, 'ISSUES');
    return prisma.workItem.findFirst({ where: { kind: 'ISSUE' } });
  }

  /** Synchronize one pull request and return its work item. */
  async function syncPullRequest(overrides: Partial<ProviderPullRequest> = {}): Promise<WorkItem | null> {
    const pullRequest: ProviderPullRequest = {
      ...shared,
      draft: false,
      headSha: 'a'.repeat(40),
      mergedAt: null,
      providerPullRequestId: '8',
      sourceBranch: 'feature',
      state: 'OPEN',
      targetBranch: 'main',
      ...overrides,
    };
    await sync({ listPullRequests: () => Promise.resolve([pullRequest]) }, 'PULL_REQUESTS');
    return prisma.workItem.findFirst({ where: { kind: 'PULL_REQUEST' } });
  }

  /** Run the synchronization of one domain with a fake provider. */
  async function sync(adapter: Partial<ProviderAdapter>, scope: 'ISSUES' | 'PULL_REQUESTS'): Promise<void> {
    const repository = await prisma.repository.findUniqueOrThrow({ where: { id: repositoryId } });
    await synchronization.synchronize({} as never, repository, adapter as ProviderAdapter, [scope]);
  }

  /** Approve the synchronized content as a manager. */
  async function approve(item: WorkItem | null, fingerprint: string, userId?: string): Promise<void> {
    await prisma.$transaction(async (transaction) => {
      const locked = await transitions.lock(transaction, item!.id);
      const decision = await transaction.workItemDecision.create({
        data: { fingerprint, kind: 'APPROVE', userId, username: 'manager', workItemId: item!.id },
      });
      await transitions.apply(
        transaction,
        locked!,
        { type: 'APPROVE' },
        {
          approved: { approvedFingerprint: fingerprint, approvedHeadSha: null, approvedTargetBranch: null },
          decisionId: decision.id,
        },
      );
    });
  }

  /** Approve the current content of the issue or pull request. */
  async function approveCurrent(item: WorkItem | null, userId?: string): Promise<void> {
    const current = await prisma.workItem.findUniqueOrThrow({
      include: { issue: true, pullRequest: true },
      where: { id: item!.id },
    });
    await approve(item, fingerprintWorkItem(current), userId);
  }

  it('announces new entries, but not those of a newly added repository', async () => {
    expect(await syncIssue()).toMatchObject({ announcedAt: expect.any(Date), state: 'NEW', stateReason: 'FOUND' });
    expect(await prisma.workItemTransition.findMany()).toEqual([
      expect.objectContaining({ fromState: null, reason: 'FOUND', toState: 'NEW' }),
    ]);
    await syncIssue({ number: '9', providerIssueId: '9' });
    expect(await prisma.workItem.findFirst({ where: { issue: { number: '9' } } })).toMatchObject({
      announcedAt: null,
      state: 'NEW',
    });
  });

  it('creates no item for closed entries', async () => {
    expect(await syncIssue({ state: 'CLOSED' })).toBeNull();
    expect(await syncPullRequest({ state: 'MERGED' })).toBeNull();
  });

  it('writes no transition when nothing changed', async () => {
    await approveCurrent(await syncIssue());
    await approveCurrent(await syncPullRequest());
    await syncIssue({ milestone: 'v2', providerUpdatedAt: new Date() });
    await syncPullRequest({ draft: true, providerUpdatedAt: new Date(), title: 'Other title' });
    expect(await prisma.workItemTransition.count()).toBe(4);
    expect(await prisma.workItem.count({ where: { state: 'APPROVED' } })).toBe(2);
  });

  it.each([
    ['title', { title: 'Changed' }],
    ['description', { body: 'Changed' }],
  ])('expires the approval of an issue when its %s changes', async (_field, change) => {
    await approveCurrent(await syncIssue());
    expect(await syncIssue(change)).toMatchObject({
      announcedAt: null,
      approvedFingerprint: null,
      state: 'NEW',
      stateReason: 'CONTENT_CHANGED',
    });
  });

  it.each([
    ['commit', { headSha: 'b'.repeat(40) }],
    ['target branch', { targetBranch: 'next' }],
  ])('expires the approval of a pull request when its %s changes', async (_field, change) => {
    await approveCurrent(await syncPullRequest());
    expect(await syncPullRequest(change)).toMatchObject({ state: 'NEW', stateReason: 'CONTENT_CHANGED' });
  });

  it('expires the approval on every update when the provider reports no commit', async () => {
    await approveCurrent(await syncPullRequest({ headSha: null }));
    expect(await syncPullRequest({ headSha: null })).toMatchObject({ state: 'APPROVED' });
    expect(await syncPullRequest({ headSha: null, providerUpdatedAt: new Date() })).toMatchObject({ state: 'NEW' });
  });

  it('keeps the status of an issue whose pull request already exists', async () => {
    const item = await syncIssue();
    const pullRequest = await syncPullRequest();
    await approveCurrent(item);
    await prisma.workItem.update({
      data: { linkedPullRequestId: pullRequest!.pullRequestId },
      where: { id: item!.id },
    });
    expect(await syncIssue({ title: 'Changed' })).toMatchObject({ state: 'APPROVED' });
  });

  it('completes closed entries and returns reopened entries to the inbox', async () => {
    await approveCurrent(await syncIssue());
    expect(await syncIssue({ state: 'CLOSED' })).toMatchObject({ approvedFingerprint: null, state: 'DONE' });
    expect(await syncIssue({ state: 'CLOSED' })).toMatchObject({ state: 'DONE', stateReason: 'CLOSED' });
    expect(await syncIssue()).toMatchObject({ announcedAt: null, state: 'NEW', stateReason: 'REOPENED' });

    await syncPullRequest();
    expect(await syncPullRequest({ state: 'MERGED' })).toMatchObject({ state: 'DONE', stateReason: 'MERGED' });
  });

  it('marks the pull request of a package update', async () => {
    const request = await prisma.updateRequest.create({ data: { repositoryId, updateType: 'PATCH' } });
    expect(await syncPullRequest({ sourceBranch: `ezrepo/${request.id}` })).toMatchObject({
      updateRequestId: request.id,
    });
    await prisma.updateRequest.update({ data: { pullRequestNumber: '99' }, where: { id: request.id } });
    expect(await syncPullRequest({ sourceBranch: `ezrepo/${request.id}` })).toMatchObject({ updateRequestId: null });
  });

  it('withdraws an approval after the user lost access', async () => {
    const manager = await fixture.createUser('manager', 'MANAGER', [repositoryId]);
    const item = await syncIssue();
    await approveCurrent(item, manager.id);
    await progress.revokeWithoutAccess();
    expect(await prisma.workItem.findFirst()).toMatchObject({ state: 'APPROVED' });
    await prisma.repositoryMembership.updateMany({ data: { role: 'VIEWER' } });
    await progress.revokeWithoutAccess([repositoryId]);
    expect(await prisma.workItem.findFirst()).toMatchObject({ state: 'NEW', stateReason: 'ACCESS_LOST' });
  });

  it('does not keep expired issues and pull requests', async () => {
    const closedAt = new Date('2026-01-02T00:00:00.000Z');
    await syncIssue();
    await syncIssue({ closedAt, state: 'CLOSED' });
    await syncPullRequest();
    await syncPullRequest({ closedAt, state: 'CLOSED' });
    await new WorkflowRunRetentionService(prisma, {} as never).deleteExpiredRecords(
      new Date('2030-01-01T00:00:00.000Z'),
    );
    expect(await prisma.workItem.count()).toBe(0);
    expect(await prisma.workItemTransition.count()).toBe(0);
  });
});
