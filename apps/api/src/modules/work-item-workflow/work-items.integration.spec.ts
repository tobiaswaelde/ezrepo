import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { Repository } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { AuthService } from '../auth/auth.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import type { RejectedWorkItemsDto, WorkItemDetailDto, WorkItemDto, WorkItemSummaryDto } from './dto/work-item.dto.js';
import { WorkItemProgressService } from './work-item-progress.service.js';

describe('work items integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fixture: UpdateRequestFixture;
  let baseUrl: string;
  let first: Repository;
  let second: Repository;
  let tokens: Record<'admin' | 'manager' | 'otherManager' | 'viewer', string>;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1`;
    prisma = app.get(PrismaService);
    fixture = new UpdateRequestFixture(prisma);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    first = await fixture.createRepository('first');
    second = await fixture.createRepository('second');
    const users = {
      admin: await fixture.createUser('admin', 'SYSTEM_ADMIN'),
      manager: await fixture.createUser('manager', 'MANAGER', [first.id]),
      otherManager: await fixture.createUser('other-manager', 'MANAGER', [second.id]),
      viewer: await fixture.createUser('viewer', 'VIEWER', [first.id]),
    };
    const session = async (id: string) => (await app.get(AuthService).createSession(id)).accessToken;
    tokens = {
      admin: await session(users.admin.id),
      manager: await session(users.manager.id),
      otherManager: await session(users.otherManager.id),
      viewer: await session(users.viewer.id),
    };
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Send one authenticated request and return its status and body. */
  async function send<T = WorkItemDetailDto>(
    user: keyof typeof tokens,
    path: string,
    body?: object,
  ): Promise<{ body: T; status: number }> {
    const response = await fetch(`${baseUrl}/work-items${path}`, {
      body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${tokens[user]}`, 'content-type': 'application/json' },
      method: body ? 'POST' : 'GET',
    });
    return { body: (await response.json()) as T, status: response.status };
  }

  /** Create an open issue with a new work item. */
  async function createIssue(repositoryId: string, number: string): Promise<string> {
    const now = new Date();
    const issue = await prisma.issue.create({
      data: {
        body: `## Problem\n\nDescription of **${number}**`,
        number,
        providerCreatedAt: now,
        providerIssueId: number,
        providerUpdatedAt: now,
        repositoryId,
        state: 'OPEN',
        title: `Issue ${number}`,
        url: `https://github.test/issues/${number}`,
      },
    });
    return createItem({ issueId: issue.id, kind: 'ISSUE', repositoryId });
  }

  /** Create the work item of an existing issue or pull request. */
  async function createItem(
    data: Pick<
      Parameters<typeof prisma.workItem.create>[0]['data'],
      'issueId' | 'kind' | 'pullRequestId' | 'updateRequestId'
    > & { repositoryId: string },
  ): Promise<string> {
    const item = await prisma.workItem.create({
      data: { ...data, stateReason: 'FOUND', transitions: { create: { reason: 'FOUND', toState: 'NEW' } } } as never,
    });
    return item.id;
  }

  /** Decide about the current content of an item. */
  async function decide(user: keyof typeof tokens, id: string, kind: string) {
    const { body } = await send('admin', `/${id}`);
    return send(user, `/${id}/decisions`, { fingerprint: body.fingerprint, kind });
  }

  it('lists the items of visible repositories without their full description', async () => {
    const id = await createIssue(first.id, '1');
    await createIssue(second.id, '1');
    const { body } = await send<{ items: WorkItemDto[] }>('viewer', '?view=NEEDS_DECISION&perPage=50');
    expect(body.items).toEqual([
      expect.objectContaining({
        decisions: [],
        excerpt: 'Problem Description of 1',
        id,
        kind: 'ISSUE',
        number: '1',
        repositoryName: 'first',
        state: 'NEW',
        title: 'Issue 1',
      }),
    ]);
    expect(body.items[0]).not.toHaveProperty('body');
    expect((await send<{ items: WorkItemDto[] }>('manager', '')).body.items[0]?.decisions).toEqual([
      'APPROVE',
      'REJECT',
    ]);
    expect((await send<{ items: WorkItemDto[] }>('admin', '?perPage=1000')).body.items).toHaveLength(2);
    expect(
      (await send<{ items: WorkItemDto[] }>('admin', `?repositoryId=${second.id}&kind=ISSUE`)).body.items,
    ).toHaveLength(1);
    expect((await send<{ items: WorkItemDto[] }>('admin', '?kind=PULL_REQUEST')).body.items).toHaveLength(0);
  });

  it('groups items by repository with the newest change first', async () => {
    await createIssue(second.id, '1');
    await createIssue(first.id, '1');
    await createIssue(first.id, '2');
    const { body } = await send<{ items: WorkItemDto[] }>('admin', '');
    expect(body.items.map(({ number, repositoryName }) => `${repositoryName}#${number}`)).toEqual([
      'first#2',
      'first#1',
      'second#1',
    ]);
  });

  it('rejects custom conditions and unknown views', async () => {
    const where = encodeURIComponent(JSON.stringify({ decisions: { some: { user: { passwordHash: 'hash' } } } }));
    expect((await send('viewer', `?where=${where}`)).status).toBe(400);
    expect((await send('viewer', '?view=OTHER')).status).toBe(400);
  });

  it('counts every visible item in exactly one view', async () => {
    await createIssue(second.id, '1');
    const approved = await createIssue(first.id, '1');
    const rejected = await createIssue(first.id, '2');
    await createIssue(first.id, '3');
    const update = await prisma.updateRequest.create({ data: { repositoryId: first.id, updateType: 'PATCH' } });
    const pullRequestId = await fixture.createPullRequest(first.id, '9', 'c'.repeat(40));
    await createItem({ kind: 'PULL_REQUEST', pullRequestId, repositoryId: first.id, updateRequestId: update.id });
    await decide('manager', approved, 'APPROVE');
    await decide('manager', rejected, 'REJECT');

    expect((await send<WorkItemSummaryDto>('viewer', '/summary')).body).toEqual({
      finished: 1,
      inProgress: 2,
      needsDecision: 1,
    });
    await prisma.repository.update({ data: { enabled: false }, where: { id: first.id } });
    expect((await send<WorkItemSummaryDto>('admin', '/summary')).body).toEqual({
      finished: 0,
      inProgress: 0,
      needsDecision: 1,
    });
  });

  it('stores an approval with its user and content', async () => {
    const id = await createIssue(first.id, '1');
    const { body, status } = await decide('manager', id, 'APPROVE');
    expect(status).toBe(200);
    expect(body).toMatchObject({
      decisions: ['WITHDRAW'],
      history: [
        { decision: null, fromState: null, reason: 'FOUND', toState: 'NEW', username: null },
        { decision: 'APPROVE', fromState: 'NEW', reason: null, toState: 'APPROVED', username: 'manager' },
      ],
      issue: { body: '## Problem\n\nDescription of **1**', workItem: { id, state: 'APPROVED' } },
      pullRequest: null,
      state: 'APPROVED',
    });
    expect(await prisma.workItem.findUnique({ where: { id } })).toMatchObject({
      announcedAt: expect.any(Date),
      approvedFingerprint: body.fingerprint,
    });
    expect((await decide('manager', id, 'WITHDRAW')).body).toMatchObject({ state: 'NEW' });
    expect((await decide('manager', id, 'REJECT')).body).toMatchObject({
      decisions: ['RECONSIDER'],
      state: 'REJECTED',
    });
    expect((await decide('manager', id, 'RECONSIDER')).body).toMatchObject({ state: 'NEW' });
  });

  it('shows viewers the details without decisions and hides other repositories', async () => {
    const id = await createIssue(first.id, '1');
    expect((await send('viewer', `/${id}`)).body.decisions).toEqual([]);
    expect((await decide('viewer', id, 'APPROVE')).status).toBe(403);
    expect((await send('otherManager', `/${id}`)).status).toBe(404);
    expect((await decide('otherManager', id, 'APPROVE')).status).toBe(404);
    expect(await prisma.workItemDecision.count()).toBe(0);
  });

  it('refuses a decision about outdated content', async () => {
    const id = await createIssue(first.id, '1');
    const { fingerprint } = (await send('manager', `/${id}`)).body;
    await prisma.issue.updateMany({ data: { title: 'Changed' } });
    expect((await send('manager', `/${id}/decisions`, { fingerprint, kind: 'APPROVE' })).status).toBe(409);
    expect((await send('manager', `/${id}/decisions`, { fingerprint: 'x', kind: 'APPROVE' })).status).toBe(400);
    expect(await prisma.workItemDecision.count()).toBe(0);
  });

  it('refuses decisions that need automation or do not fit the status', async () => {
    const id = await createIssue(first.id, '1');
    expect((await decide('manager', id, 'APPROVE_PLAN')).status).toBe(400);
    expect((await decide('manager', id, 'WITHDRAW')).status).toBe(409);
  });

  it('accepts only one of two decisions at the same time', async () => {
    const id = await createIssue(first.id, '1');
    const results = await Promise.all([decide('manager', id, 'APPROVE'), decide('admin', id, 'APPROVE')]);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await prisma.workItemDecision.count()).toBe(1);
  });

  it('leaves the pull request of a package update to the updates page', async () => {
    const request = await prisma.updateRequest.create({ data: { repositoryId: first.id, updateType: 'PATCH' } });
    const pullRequestId = await fixture.createPullRequest(first.id, '9', 'c'.repeat(40));
    const id = await createItem({
      kind: 'PULL_REQUEST',
      pullRequestId,
      repositoryId: first.id,
      updateRequestId: request.id,
    });
    expect((await send('manager', `/${id}`)).body).toMatchObject({ decisions: [], updateRequestId: request.id });
    expect((await decide('manager', id, 'APPROVE')).status).toBe(409);
  });

  it('rejects several items and skips those that cannot be rejected', async () => {
    const [one, two, approved, foreign] = [
      await createIssue(first.id, '1'),
      await createIssue(first.id, '2'),
      await createIssue(first.id, '3'),
      await createIssue(second.id, '4'),
    ];
    await decide('manager', approved, 'APPROVE');
    const ids = [one, two, approved, foreign];
    const { body, status } = await send<RejectedWorkItemsDto>('manager', '/reject', { ids });
    expect(status).toBe(200);
    expect(body.rejectedIds.toSorted()).toEqual([one, two].toSorted());
    expect((await send<RejectedWorkItemsDto>('viewer', '/reject', { ids })).body.rejectedIds).toEqual([]);
    expect(await prisma.workItem.count({ where: { state: 'REJECTED' } })).toBe(2);
  });

  it('withdraws an approval after its user lost access', async () => {
    const id = await createIssue(first.id, '1');
    await decide('manager', id, 'APPROVE');
    await prisma.repositoryMembership.deleteMany({ where: { repositoryId: first.id } });
    await app.get(WorkItemProgressService).revokeWithoutAccess();
    expect((await send('admin', `/${id}`)).body).toMatchObject({ state: 'NEW', stateReason: 'ACCESS_LOST' });
  });
});
