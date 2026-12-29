import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { Prisma, PullRequest, User, WorkflowRunStatus, WorkItem } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { AuthService } from '../auth/auth.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import type { WorkItemDetailDto } from './dto/work-item.dto.js';
import { WorkItemMergeService } from './work-item-merge.service.js';
import { WorkItemProgressService } from './work-item-progress.service.js';

const minute = 60_000;

describe('merges of approved pull requests', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fixture: UpdateRequestFixture;
  let baseUrl: string;
  let repositoryId: string;
  let manager: User;
  let token: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1/work-items`;
    prisma = app.get(PrismaService);
    fixture = new UpdateRequestFixture(prisma);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    repositoryId = (await fixture.createRepository('app', { mergesEnabledAt: new Date() })).id;
    manager = await fixture.createUser('manager', 'MANAGER', [repositoryId]);
    token = (await app.get(AuthService).createSession(manager.id)).accessToken;
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Create a pull request with one check per status and its work item. */
  async function createItem(
    statuses: WorkflowRunStatus[] = ['SUCCESS'],
    changes: Prisma.PullRequestUpdateInput = {},
  ): Promise<string> {
    const pullRequestId = await fixture.createPullRequest(repositoryId, '7', 'b'.repeat(40), statuses);
    await prisma.pullRequest.update({ data: changes, where: { id: pullRequestId } });
    const item = await prisma.workItem.create({ data: { kind: 'PULL_REQUEST', pullRequestId, repositoryId } });
    return item.id;
  }

  /** Read the item as the manager sees it. */
  async function read(id: string): Promise<WorkItemDetailDto> {
    const response = await fetch(`${baseUrl}/${id}`, { headers: { authorization: `Bearer ${token}` } });
    return (await response.json()) as WorkItemDetailDto;
  }

  /** Decide about the current content and return the response status. */
  async function decide(id: string, kind = 'APPROVE'): Promise<number> {
    const { fingerprint } = await read(id);
    const response = await fetch(`${baseUrl}/${id}/decisions`, {
      body: JSON.stringify({ fingerprint, kind }),
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      method: 'POST',
    });
    return response.status;
  }

  /** Check approvals after a synchronization that ran some time after the last status change. */
  async function advance(id: string, elapsedMs = 2 * minute): Promise<WorkItem> {
    const { stateChangedAt } = await prisma.workItem.findUniqueOrThrow({ where: { id } });
    const now = new Date(stateChangedAt.getTime() + elapsedMs);
    await prisma.repository.update({ data: { lastSyncAt: now }, where: { id: repositoryId } });
    await app.get(WorkItemMergeService).advanceAll(now);
    return prisma.workItem.findUniqueOrThrow({ where: { id } });
  }

  /** Change the pull request at the provider and synchronize it. */
  async function synchronize(data: Prisma.PullRequestUpdateInput): Promise<PullRequest> {
    const { id } = await prisma.pullRequest.findFirstOrThrow({ where: { number: '7' } });
    const pullRequest = await prisma.pullRequest.update({ data, where: { id } });
    await prisma.$transaction((transaction) =>
      app.get(WorkItemProgressService).synchronizePullRequest(transaction, pullRequest, false),
    );
    return pullRequest;
  }

  it('creates one task for the approved commit after all checks passed', async () => {
    const id = await createItem();
    expect(await read(id)).toMatchObject({ approvalBlocker: null, mergesAfterApproval: true });
    expect(await decide(id)).toBe(200);

    // The provider may still create checks of a new commit.
    await advance(id, minute / 2);
    expect(await prisma.workItemTask.count()).toBe(0);
    expect(await advance(id)).toMatchObject({ state: 'APPROVED' });
    await advance(id, 3 * minute);
    const decision = await prisma.workItemDecision.findFirstOrThrow();
    expect(await prisma.workItemTask.findMany()).toEqual([
      expect.objectContaining({
        decisionId: decision.id,
        kind: 'MERGE',
        payload: { expectedHeadSha: 'b'.repeat(40), expectedTargetBranch: 'main' },
        status: 'AVAILABLE',
      }),
    ]);
  });

  it('waits for pending checks and queues a synchronization', async () => {
    const id = await createItem(['SUCCESS', 'RUNNING']);
    await decide(id);
    expect(await advance(id)).toMatchObject({ state: 'APPROVED' });
    expect(await prisma.workItemTask.count()).toBe(0);
    await app.get(WorkItemMergeService).advanceAll(new Date(Date.now() + 60 * minute));
    expect(await prisma.repositorySyncRequest.count({ where: { repositoryId } })).toBe(1);
  });

  it('fails an approval with a failed check and starts again after a retry', async () => {
    const id = await createItem(['SUCCESS', 'FAILED']);
    expect((await read(id)).decisions).toEqual(['APPROVE', 'REJECT']);
    await decide(id);
    expect(await advance(id)).toMatchObject({ announcedAt: null, state: 'FAILED', stateReason: 'CHECKS_FAILED' });
    expect((await read(id)).decisions).toEqual(['REJECT', 'RETRY']);

    await prisma.workflowRun.updateMany({ data: { status: 'SUCCESS' } });
    expect(await decide(id, 'RETRY')).toBe(200);
    expect(await advance(id)).toMatchObject({ approvedHeadSha: 'b'.repeat(40), state: 'APPROVED' });
    expect(await prisma.workItemTask.count({ where: { status: 'AVAILABLE' } })).toBe(1);
  });

  it('refuses the approval of a pull request without checks and fails one that lost them', async () => {
    const id = await createItem([]);
    expect(await read(id)).toMatchObject({ approvalBlocker: 'NO_CHECKS', decisions: ['REJECT'] });
    expect(await decide(id)).toBe(409);
    await prisma.repository.update({ data: { mergesEnabledAt: null }, where: { id: repositoryId } });
    expect(await read(id)).toMatchObject({ approvalBlocker: null, mergesAfterApproval: false });

    await prisma.workItem.deleteMany();
    await prisma.pullRequest.deleteMany();
    await prisma.repository.update({ data: { mergesEnabledAt: new Date() }, where: { id: repositoryId } });
    const other = await createItem();
    await decide(other);
    await prisma.workflowRun.deleteMany();
    expect(await advance(other)).toMatchObject({ state: 'APPROVED' });
    expect(await advance(other, 61 * minute)).toMatchObject({ state: 'FAILED', stateReason: 'CHECKS_MISSING' });
  });

  it('refuses the approval of a draft and does not merge a later one', async () => {
    const id = await createItem(['SUCCESS'], { draft: true });
    expect(await read(id)).toMatchObject({ approvalBlocker: 'DRAFT', decisions: ['REJECT'] });
    expect(await decide(id)).toBe(409);
    await synchronize({ draft: false });
    expect(await decide(id)).toBe(200);
    await synchronize({ draft: true });
    expect(await advance(id)).toMatchObject({ state: 'APPROVED' });
    expect(await prisma.workItemTask.count()).toBe(0);
  });

  it.each([
    ['commit', { headSha: 'c'.repeat(40) }],
    ['target branch', { targetBranch: 'release' }],
  ])('cancels the task when the %s changes', async (_, change) => {
    const id = await createItem();
    await decide(id);
    await advance(id);
    await synchronize(change);
    expect(await prisma.workItemTask.findFirst()).toMatchObject({ status: 'CANCELLED' });
    expect(await prisma.workItem.findFirst()).toMatchObject({
      approvedHeadSha: null,
      approvedTargetBranch: null,
      state: 'NEW',
      stateReason: 'CONTENT_CHANGED',
    });
  });

  it('completes the item after a manual merge', async () => {
    const id = await createItem();
    await decide(id);
    await advance(id);
    await synchronize({ state: 'MERGED' });
    expect(await prisma.workItemTask.findFirst()).toMatchObject({ status: 'CANCELLED' });
    expect(await prisma.workItem.findFirst()).toMatchObject({ state: 'DONE', stateReason: 'MERGED' });
  });

  it('ignores approvals from before the activation', async () => {
    const id = await createItem(['FAILED']);
    await decide(id);
    await prisma.repository.update({ data: { mergesEnabledAt: new Date() }, where: { id: repositoryId } });
    expect(await advance(id)).toMatchObject({ state: 'APPROVED' });
    expect(await prisma.workItemTask.count()).toBe(0);
  });

  it('creates no task after the approving user lost access', async () => {
    const id = await createItem();
    await decide(id);
    await prisma.repositoryMembership.deleteMany({ where: { userId: manager.id } });
    await app.get(WorkItemProgressService).revokeWithoutAccess();
    expect(await advance(id)).toMatchObject({ state: 'NEW', stateReason: 'ACCESS_LOST' });
    expect(await prisma.workItemTask.count()).toBe(0);
  });
});
