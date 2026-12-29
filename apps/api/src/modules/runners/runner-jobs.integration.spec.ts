import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { Prisma, UpdateJobKind } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { ApiTokenService } from '../api-tokens/api-token.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import type { RunnerJobDto } from './dto/runner-job.dto.js';
import { RunnersService } from './runners.service.js';

const oldHead = 'b'.repeat(40);
const newHead = 'c'.repeat(40);

describe('runner jobs integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let fixture: UpdateRequestFixture;
  let baseUrl: string;
  let repositoryId: string;
  let userId: string;
  let token: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    baseUrl = `${await app.getUrl()}/api/v1/runner/jobs`;
    prisma = app.get(PrismaService);
    fixture = new UpdateRequestFixture(prisma);
  });
  beforeEach(async () => {
    await new TestDatabaseService(prisma).cleanup();
    repositoryId = (await fixture.createRepository('first')).id;
    userId = (await fixture.createUser('admin', 'SYSTEM_ADMIN')).id;
    await prisma.runnerRepository.deleteMany();
    ({ token } = await app.get(RunnersService).create({ name: 'n8n', repositoryIds: [repositoryId] }));
    await prisma.runnerRepository.updateMany({ data: { repairRules: ['regenerate-lockfile', 'format'] } });
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Create a request with one available job. */
  async function createRequest(
    packageName: string,
    request: Partial<Prisma.UpdateRequestUncheckedCreateInput> = {},
    job: { headSha?: string; kind: UpdateJobKind; repairRule?: string } = { kind: 'APPLY' },
  ): Promise<string> {
    const update = await fixture.createPackageUpdate(repositoryId, packageName);
    const created = await prisma.updateRequest.create({
      data: {
        decisions: { create: { kind: 'APPLY', userId, username: 'admin' } },
        items: {
          create: {
            activePackageUpdateId: update.id,
            fromVersion: '1.0.0',
            manager: 'npm',
            manifest: 'package.json',
            packageName,
            packageUpdateId: update.id,
            toVersion: '1.0.1',
            updateType: 'PATCH',
          },
        },
        jobs: { create: job },
        repositoryId,
        updateType: 'PATCH',
        ...request,
      },
    });
    return created.id;
  }

  /** Send one runner request. */
  function send(path: string, body?: object, bearer = token): Promise<Response> {
    return fetch(`${baseUrl}${path}`, {
      body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${bearer}`, 'content-type': 'application/json' },
      method: 'POST',
    });
  }

  /** Claim one job that must be available. */
  async function claim(): Promise<RunnerJobDto> {
    const response = await send('/claim');
    expect(response.status).toBe(200);
    return (await response.json()) as RunnerJobDto;
  }

  /** Report a result for a claimed job and return the response status. */
  async function finish(job: RunnerJobDto, result: object): Promise<number> {
    return (await send(`/${job.id}/result`, { leaseId: job.leaseId, ...result })).status;
  }

  it('leases the oldest job with data only', async () => {
    const id = await createRequest('alpha');
    await createRequest('beta');

    expect(await claim()).toEqual({
      branchName: `ezrepo/${id}`,
      codingProjectKey: null,
      expectedHeadSha: null,
      id: expect.any(String) as string,
      items: [
        { fromVersion: '1.0.0', manager: 'npm', manifest: 'package.json', packageName: 'alpha', toVersion: '1.0.1' },
      ],
      kind: 'APPLY',
      leaseExpiresAt: expect.any(String) as string,
      leaseId: expect.any(String) as string,
      pullRequestNumber: null,
      repairRule: null,
      repositoryId,
      timeLimitSeconds: null,
    });
  });

  it('never gives the same job to parallel claims', async () => {
    await createRequest('alpha');
    await createRequest('beta');

    const responses = await Promise.all(Array.from({ length: 6 }, () => send('/claim')));

    const jobs = await Promise.all(
      responses.filter(({ status }) => status === 200).map(async (response) => (await response.json()) as RunnerJobDto),
    );
    expect(jobs.length).toBeGreaterThan(0);
    expect(new Set(jobs.map(({ id }) => id)).size).toBe(jobs.length);
    if (jobs.length < 2) await claim();
    expect((await send('/claim')).status).toBe(204);
    expect(await prisma.updateJob.count({ where: { attempt: 1, status: 'LEASED' } })).toBe(2);
  });

  it('offers a job again after its lease expired and rejects the old lease', async () => {
    await createRequest('alpha');
    const first = await claim();
    expect((await send(`/${first.id}/heartbeat`, { leaseId: randomUUID() })).status).toBe(409);
    expect((await send(`/${first.id}/heartbeat`, { leaseId: first.leaseId })).status).toBe(204);
    await prisma.updateJob.updateMany({ data: { leaseExpiresAt: new Date(Date.now() - 1) } });

    expect((await send(`/${first.id}/heartbeat`, { leaseId: first.leaseId })).status).toBe(409);
    expect(await finish(first, { headSha: newHead, outcome: 'SUCCEEDED', pullRequestNumber: 7 })).toBe(409);
    const second = await claim();

    expect(second).toMatchObject({ branchName: first.branchName, id: first.id });
    expect(second.leaseId).not.toBe(first.leaseId);
    expect(await finish(first, { headSha: newHead, outcome: 'SUCCEEDED', pullRequestNumber: 7 })).toBe(409);
    expect(await finish(second, { headSha: newHead, outcome: 'SUCCEEDED', pullRequestNumber: 7 })).toBe(204);
  });

  it('stores a repeated result once', async () => {
    const id = await createRequest('alpha');
    const job = await claim();
    const result = { errorCode: null, headSha: newHead, outcome: 'SUCCEEDED', pullRequestNumber: 7 };

    expect(await finish(job, result)).toBe(204);
    const stored = await prisma.updateRequest.findUniqueOrThrow({ where: { id } });
    expect(stored).toMatchObject({ headSha: newHead, pullRequestNumber: '7', state: 'CHECKING' });
    expect(await finish(job, result)).toBe(204);
    expect(await prisma.updateRequest.findUniqueOrThrow({ where: { id } })).toEqual(stored);
  });

  it.each([
    ['a free-form log', { errorCode: 'INTERNAL', log: 'secret', outcome: 'FAILED' }],
    ['an unknown error code', { errorCode: 'token abc', outcome: 'FAILED' }],
    ['a failure without a code', { outcome: 'FAILED' }],
    ['a success without a pull request', { headSha: newHead, outcome: 'SUCCEEDED' }],
    ['a success without a commit', { outcome: 'SUCCEEDED', pullRequestNumber: 7 }],
  ])('rejects %s', async (_, result) => {
    await createRequest('alpha');
    expect(await finish(await claim(), result)).toBe(400);
    expect(await prisma.updateJob.count({ where: { status: 'LEASED' } })).toBe(1);
  });

  it.each([
    [{ outcome: 'NO_CHANGE' }, { cancelReason: 'VERSION_MISMATCH', state: 'CANCELLED' }],
    [
      { errorCode: 'VERSION_MISMATCH', outcome: 'FAILED' },
      { cancelReason: 'VERSION_MISMATCH', state: 'CANCELLED' },
    ],
    [
      { errorCode: 'NOT_ALLOWED', outcome: 'FAILED' },
      { cancelReason: null, state: 'NEEDS_HELP' },
    ],
  ])('handles the APPLY result %j', async (result, expected) => {
    const id = await createRequest('alpha');
    expect(await finish(await claim(), result)).toBe(204);
    expect(await prisma.updateRequest.findUniqueOrThrow({ where: { id } })).toMatchObject(expected);
  });

  it('runs each repair rule once', async () => {
    const request = { headSha: oldHead, pullRequestNumber: '7', state: 'REPAIRING' as const };
    const id = await createRequest('alpha', request, {
      headSha: oldHead,
      kind: 'REPAIR',
      repairRule: 'regenerate-lockfile',
    });
    const first = await claim();
    expect(first).toMatchObject({ expectedHeadSha: oldHead, pullRequestNumber: 7, repairRule: 'regenerate-lockfile' });
    expect(await finish(first, { outcome: 'NO_CHANGE' })).toBe(204);

    const second = await claim();
    expect(second).toMatchObject({ kind: 'REPAIR', repairRule: 'format' });
    expect(await finish(second, { errorCode: 'RULE_FAILED', outcome: 'FAILED' })).toBe(204);

    expect((await send('/claim')).status).toBe(204);
    expect((await prisma.updateRequest.findUniqueOrThrow({ where: { id } })).state).toBe('NEEDS_HELP');
  });

  it('checks the commit of a successful repair', async () => {
    const id = await createRequest(
      'alpha',
      { headSha: oldHead, pullRequestNumber: '7', state: 'REPAIRING' },
      { headSha: oldHead, kind: 'REPAIR', repairRule: 'format' },
    );
    expect(await finish(await claim(), { headSha: newHead, outcome: 'SUCCEEDED' })).toBe(204);
    expect(await prisma.updateRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({
      headSha: newHead,
      state: 'CHECKING',
    });
  });

  it.each([
    [{ outcome: 'SUCCEEDED' }, 'MERGING'],
    [{ errorCode: 'CHECKS_NOT_PASSED', outcome: 'FAILED' }, 'AWAITING_MERGE'],
    [{ errorCode: 'HEAD_CHANGED', outcome: 'FAILED' }, 'CHECKING'],
  ])('moves a MERGE result %j to %s', async (result, state) => {
    const id = await createRequest(
      'alpha',
      { headSha: oldHead, pullRequestNumber: '7', state: 'MERGING' },
      { headSha: oldHead, kind: 'MERGE' },
    );
    expect(await finish(await claim(), result)).toBe(204);
    expect((await prisma.updateRequest.findUniqueOrThrow({ where: { id } })).state).toBe(state);
  });

  /** Create a request whose AI repair is available. */
  async function createAiRepair(): Promise<string> {
    await prisma.repository.updateMany({ data: { aiTimeLimitMinutes: 20, codingProjectKey: 'first' } });
    return createRequest(
      'alpha',
      { aiAttempted: true, headSha: oldHead, pullRequestNumber: '7', state: 'AI_REPAIRING' },
      { headSha: oldHead, kind: 'AI_REPAIR' },
    );
  }

  it('leases an AI repair once and only on request', async () => {
    await createAiRepair();
    expect((await send('/claim')).status).toBe(204);
    expect((await send('/claim', { kinds: ['UNKNOWN'] })).status).toBe(400);

    const response = await send('/claim', { kinds: ['AI_REPAIR'] });
    expect(await response.json()).toMatchObject({
      codingProjectKey: 'first',
      expectedHeadSha: oldHead,
      kind: 'AI_REPAIR',
      pullRequestNumber: 7,
      timeLimitSeconds: 1200,
    });

    await prisma.updateJob.updateMany({ data: { leaseExpiresAt: new Date(0) } });
    expect((await send('/claim', { kinds: ['AI_REPAIR'] })).status).toBe(204);
  });

  it.each([
    [{ headSha: newHead, outcome: 'SUCCEEDED' }, 'CHECKING'],
    [{ errorCode: 'HEAD_CHANGED', outcome: 'FAILED' }, 'CHECKING'],
    [{ errorCode: 'TIME_LIMIT', outcome: 'FAILED' }, 'NEEDS_HELP'],
    [{ outcome: 'NO_CHANGE' }, 'NEEDS_HELP'],
  ])('moves an AI_REPAIR result %j to %s', async (result, state) => {
    const id = await createAiRepair();
    const job = (await (await send('/claim', { kinds: ['AI_REPAIR'] })).json()) as RunnerJobDto;

    expect(await finish(job, result)).toBe(204);
    expect(await prisma.updateRequest.findUniqueOrThrow({ include: { jobs: true }, where: { id } })).toMatchObject({
      aiAttempted: true,
      jobs: [{ kind: 'AI_REPAIR' }],
      state,
    });
  });

  it('serves only assigned repositories that permit updates and have a valid approval', async () => {
    const id = await createRequest('alpha');
    const other = await app.get(RunnersService).create({ name: 'other', repositoryIds: [] });
    expect((await send('/claim', undefined, other.token)).status).toBe(204);
    await prisma.repository.updateMany({ data: { updatesEnabled: false } });
    expect((await send('/claim')).status).toBe(204);
    await prisma.repository.updateMany({ data: { updatesEnabled: true } });

    const job = await prisma.updateJob.findFirstOrThrow({ where: { updateRequestId: id } });
    const foreign = await send(
      `/${job.id}/result`,
      { errorCode: 'INTERNAL', leaseId: randomUUID(), outcome: 'FAILED' },
      other.token,
    );
    expect(foreign.status).toBe(404);

    await prisma.user.updateMany({ data: { role: 'VIEWER' } });
    expect((await send('/claim')).status).toBe(204);
    expect(await prisma.updateRequest.findUniqueOrThrow({ where: { id } })).toMatchObject({
      cancelReason: 'ACCESS_LOST',
      state: 'CANCELLED',
    });
  });

  it('accepts an API token for package updates, limited to its repositories', async () => {
    await createRequest('alpha');
    const second = (await fixture.createRepository('second')).id;
    const runner = await prisma.runner.findFirstOrThrow({ where: { name: 'n8n' } });
    await prisma.runnerRepository.updateMany({ data: { runnerId: runner.id }, where: { repositoryId: second } });
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    const [covered, foreign, labels] = await Promise.all(
      (
        [
          ['runner:packages', repositoryId],
          ['runner:packages', second],
          ['runner:labels', repositoryId],
        ] as const
      ).map(([permission, id]) =>
        app.get(ApiTokenService).create(user, {
          allRepositories: false,
          name: 'n8n',
          permissions: [permission],
          repositoryIds: [id],
          runnerId: runner.id,
        }),
      ),
    );

    expect((await send('/claim', undefined, labels!.token)).status).toBe(403);
    expect((await send('/claim', undefined, foreign!.token)).status).toBe(204);
    const response = await send('/claim', undefined, covered!.token);
    expect(response.status).toBe(200);
    const job = (await response.json()) as RunnerJobDto;
    const lease = { leaseId: job.leaseId };
    expect((await send(`/${job.id}/heartbeat`, lease, foreign!.token)).status).toBe(409);
    expect((await send(`/${job.id}/heartbeat`, lease, covered!.token)).status).toBe(204);
    const result = { ...lease, errorCode: 'INTERNAL', outcome: 'FAILED' };
    expect((await send(`/${job.id}/result`, result, foreign!.token)).status).toBe(404);
    expect((await send(`/${job.id}/result`, result, covered!.token)).status).toBe(204);
  });
});
