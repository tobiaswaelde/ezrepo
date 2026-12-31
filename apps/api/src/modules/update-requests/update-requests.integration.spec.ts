import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { Repository } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { AuthService } from '../auth/auth.service.js';
import type { UpdateRepositoryStatusDto, UpdateRequestDetailDto } from './dto/update-request.dto.js';
import { UpdateRequestFixture } from './update-request.fixture.js';
import { UpdateRequestsService } from './update-requests.service.js';

const headSha = 'b'.repeat(40);

describe('update requests integration', () => {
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
  async function send<T = UpdateRequestDetailDto>(
    user: keyof typeof tokens,
    path: string,
    body?: object,
  ): Promise<{ body: T; status: number }> {
    const response = await fetch(`${baseUrl}/update-requests${path}`, {
      body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${tokens[user]}`, 'content-type': 'application/json' },
      method: body ? 'POST' : 'GET',
    });
    return { body: (await response.json()) as T, status: response.status };
  }

  /** Approve updates as one user. */
  function approve(user: keyof typeof tokens, ...updates: Array<{ id: string }>) {
    return send(user, '', { packageUpdateIds: updates.map(({ id }) => id) });
  }

  /** List the visible updates of the viewer with their active requests. */
  async function listUpdates(): Promise<object[]> {
    const response = await fetch(
      `${baseUrl}/package-updates?fields=id,packageName,activeRequestId,activeRequestState`,
      { headers: { authorization: `Bearer ${tokens.viewer}` } },
    );
    return ((await response.json()) as { items: object[] }).items;
  }

  it('records the approval of exact versions and queues one job', async () => {
    const patch = await fixture.createPackageUpdate(first.id, 'alpha');
    const minor = await fixture.createPackageUpdate(first.id, 'beta', { newVersion: '1.1.0', updateType: 'MINOR' });

    const { body, status } = await approve('manager', patch, minor);

    expect(status).toBe(201);
    expect(body).toMatchObject({
      canManage: true,
      decisions: [{ kind: 'APPLY', username: 'manager' }],
      items: [
        { fromVersion: '1.0.0', packageName: 'alpha', toVersion: '1.0.1' },
        { fromVersion: '1.0.0', packageName: 'beta', toVersion: '1.1.0' },
      ],
      jobs: [{ kind: 'APPLY', repairRule: null, status: 'AVAILABLE' }],
      state: 'QUEUED',
      updateType: 'MINOR',
    });
    const active = { activeRequestId: body.id, activeRequestState: 'QUEUED' };
    expect(await listUpdates()).toMatchObject([active, active]);
  });

  it('starts only one update when an approval is given twice', async () => {
    const update = await fixture.createPackageUpdate(first.id, 'alpha');

    const results = await Promise.all([approve('manager', update), approve('admin', update)]);

    expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
    expect(await prisma.updateRequest.count()).toBe(1);
    expect(await prisma.updateJob.count()).toBe(1);
  });

  it('approves a major update only on its own', async () => {
    const major = await fixture.createPackageUpdate(first.id, 'alpha', { newVersion: '2.0.0', updateType: 'MAJOR' });
    const patch = await fixture.createPackageUpdate(first.id, 'beta');

    expect((await approve('manager', major, patch)).status).toBe(400);
    expect(await approve('manager', major)).toMatchObject({ body: { updateType: 'MAJOR' }, status: 201 });
  });

  it('rejects bundles of several repositories, versions, or unavailable updates', async () => {
    const update = await fixture.createPackageUpdate(first.id, 'alpha');
    const minor = await fixture.createPackageUpdate(first.id, 'alpha', { newVersion: '1.1.0', updateType: 'MINOR' });
    const foreign = await fixture.createPackageUpdate(second.id, 'alpha');
    const gone = await fixture.createPackageUpdate(first.id, 'gone', { state: 'GONE' });

    expect((await approve('admin', update, foreign)).status).toBe(400);
    expect((await approve('admin', update, minor)).status).toBe(400);
    expect((await approve('admin', update, gone)).status).toBe(404);
    expect((await approve('admin')).status).toBe(400);
    expect(await prisma.updateRequest.count()).toBe(0);
  });

  it('refuses decisions of viewers and hides requests from managers of other repositories', async () => {
    const update = await fixture.createPackageUpdate(first.id, 'alpha');
    expect((await approve('viewer', update)).status).toBe(403);
    expect((await approve('otherManager', update)).status).toBe(404);
    const { body } = await approve('manager', update);

    expect(await send('viewer', `/${body.id}`)).toMatchObject({
      body: { canManage: false, decisions: [{ kind: 'APPLY' }] },
      status: 200,
    });
    expect((await send('viewer', `/${body.id}/cancel`, {})).status).toBe(403);
    expect((await send('viewer', `/${body.id}/merge`, { headSha })).status).toBe(403);
    expect((await send('otherManager', `/${body.id}`)).status).toBe(404);
    expect((await send('otherManager', `/${body.id}/cancel`, {})).status).toBe(404);
    expect(await send('viewer', '')).toMatchObject({ body: { items: [{ id: body.id }] } });
    expect(await send('otherManager', '')).toMatchObject({ body: { items: [] } });
  });

  it('rejects filters on relations', async () => {
    const filter = encodeURIComponent(JSON.stringify({ decisions: { some: { user: { passwordHash: 'hash' } } } }));
    expect((await send('viewer', `?where=${filter}`)).status).toBe(400);
  });

  it.each([
    ['NOT_ENABLED', () => prisma.repository.update({ data: { updatesEnabled: false }, where: { id: first.id } })],
    ['NO_RUNNER', () => prisma.runnerRepository.deleteMany({ where: { repositoryId: first.id } })],
    ['NO_CHECKS', () => prisma.workflowRun.deleteMany({ where: { repositoryId: first.id } })],
    ['PROVIDER_NOT_SUPPORTED', () => prisma.providerAccount.updateMany({ data: { providerType: 'FORGEJO' } })],
  ])('reports %s and refuses the approval', async (blocker, prepare) => {
    const update = await fixture.createPackageUpdate(first.id, 'alpha');
    await prepare();

    const { body } = await send<UpdateRepositoryStatusDto[]>('viewer', '/repositories');
    expect(body).toMatchObject([{ blocker, canManage: false, repositoryId: first.id }]);
    expect((await approve('manager', update)).status).toBe(409);
  });

  it('describes a repository that permits updates', async () => {
    const { body } = await send<UpdateRepositoryStatusDto[]>('manager', '/repositories');
    expect(body).toMatchObject([
      { blocker: null, canManage: true, repositoryId: first.id, runnerLastSeenAt: expect.any(String) as string },
    ]);
  });

  it('cancels once and permits a new approval afterwards', async () => {
    const update = await fixture.createPackageUpdate(first.id, 'alpha');
    const { body } = await approve('manager', update);

    expect(await send('manager', `/${body.id}/cancel`, {})).toMatchObject({
      body: {
        cancelReason: 'USER',
        decisions: [{ kind: 'APPLY' }, { kind: 'CANCEL', username: 'manager' }],
        jobs: [{ status: 'CANCELLED' }],
        state: 'CANCELLED',
      },
      status: 200,
    });
    expect((await send('manager', `/${body.id}/cancel`, {})).status).toBe(409);
    expect(await listUpdates()).toMatchObject([{ activeRequestId: null, activeRequestState: null }]);
    expect((await approve('manager', update)).status).toBe(201);
  });

  it('confirms a merge only for the displayed commit and does not cancel a running merge', async () => {
    const { body } = await approve('manager', await fixture.createPackageUpdate(first.id, 'alpha'));
    expect((await send('manager', `/${body.id}/merge`, { headSha })).status).toBe(409);
    await prisma.updateRequest.update({ data: { headSha, state: 'AWAITING_MERGE' }, where: { id: body.id } });

    expect((await send('manager', `/${body.id}/merge`, { headSha: 'c'.repeat(40) })).status).toBe(409);
    const confirmations = await Promise.all([
      send('manager', `/${body.id}/merge`, { headSha }),
      send('admin', `/${body.id}/merge`, { headSha }),
    ]);
    expect(confirmations.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await prisma.updateJob.count({ where: { headSha, kind: 'MERGE', status: 'AVAILABLE' } })).toBe(1);

    await prisma.updateJob.updateMany({ data: { status: 'LEASED' }, where: { kind: 'MERGE' } });
    expect((await send('manager', `/${body.id}/cancel`, {})).status).toBe(409);
  });

  it('allows one AI repair for the displayed commit of a request that needs help', async () => {
    const { body } = await approve('manager', await fixture.createPackageUpdate(first.id, 'alpha'));
    const path = `/${body.id}/ai-repair`;
    const countJobs = () => prisma.updateJob.count({ where: { kind: 'AI_REPAIR' } });
    expect((await send('manager', path, { headSha })).status).toBe(409);
    await prisma.updateRequest.update({
      data: { headSha, pullRequestNumber: '7', state: 'NEEDS_HELP' },
      where: { id: body.id },
    });

    expect((await send('manager', path, { headSha })).status).toBe(409);
    expect((await send('manager', `/${body.id}`)).body.aiRepairBlocker).toBe('NO_CODING_PROJECT');
    await prisma.repository.update({
      data: { codingAgent: 'CLAUDE', codingProjectKey: 'first' },
      where: { id: first.id },
    });
    expect((await send('manager', path, { headSha })).status).toBe(409);
    expect((await send('manager', `/${body.id}`)).body.aiRepairBlocker).toBe('AGENT_NOT_SUPPORTED');
    await prisma.repository.update({ data: { codingAgent: 'OPENCODE' }, where: { id: first.id } });
    expect((await send('manager', path, { headSha: 'c'.repeat(40) })).status).toBe(409);
    expect((await send('viewer', path, { headSha })).status).toBe(403);
    expect((await send('otherManager', path, { headSha })).status).toBe(404);
    expect(await countJobs()).toBe(0);
    expect(await prisma.updateDecision.count({ where: { kind: 'AI_REPAIR' } })).toBe(0);

    const confirmations = await Promise.all([send('manager', path, { headSha }), send('manager', path, { headSha })]);
    expect(confirmations.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await send('manager', `/${body.id}`)).body).toMatchObject({
      aiRepairBlocker: 'ALREADY_ATTEMPTED',
      aiTimeLimitMinutes: 30,
      decisions: [{ kind: 'APPLY' }, { headSha, kind: 'AI_REPAIR', username: 'manager' }],
      state: 'AI_REPAIRING',
    });

    await prisma.updateRequest.update({ data: { state: 'NEEDS_HELP' }, where: { id: body.id } });
    expect((await send('manager', path, { headSha })).status).toBe(409);
    expect(await countJobs()).toBe(1);
  });

  it('offers no AI repair without a pull request', async () => {
    const { body } = await approve('manager', await fixture.createPackageUpdate(first.id, 'alpha'));
    await prisma.repository.update({ data: { codingProjectKey: 'first' }, where: { id: first.id } });
    await prisma.updateRequest.update({ data: { state: 'NEEDS_HELP' }, where: { id: body.id } });

    expect((await send('manager', `/${body.id}`)).body.aiRepairBlocker).toBe('NO_PULL_REQUEST');
    expect((await send('manager', `/${body.id}/ai-repair`, { headSha })).status).toBe(409);
  });

  it('cancels steps that have not started when the approver loses access', async () => {
    const waiting = await approve('manager', await fixture.createPackageUpdate(first.id, 'alpha'));
    const running = await approve('manager', await fixture.createPackageUpdate(first.id, 'beta'));
    const unaffected = await approve('admin', await fixture.createPackageUpdate(first.id, 'gamma'));
    await prisma.updateJob.updateMany({
      data: { status: 'LEASED' },
      where: { updateRequestId: running.body.id },
    });
    const service = app.get(UpdateRequestsService);
    await service.cancelWithoutAccess();
    expect(await prisma.updateRequest.count({ where: { state: 'CANCELLED' } })).toBe(0);

    await prisma.repositoryMembership.updateMany({ data: { role: 'VIEWER' }, where: { repositoryId: first.id } });
    await service.cancelWithoutAccess([first.id]);

    const states = async () =>
      Promise.all(
        [waiting, running, unaffected].map(async ({ body }) => (await send('admin', `/${body.id}`)).body.state),
      );
    expect(await states()).toEqual(['CANCELLED', 'QUEUED', 'QUEUED']);
    expect((await send('admin', `/${waiting.body.id}`)).body.cancelReason).toBe('ACCESS_LOST');
  });
});
