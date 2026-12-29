import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { WorkItemSyncService } from './work-item-sync.service.js';

describe('pull request workflow status integration', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);
  const service = new WorkItemSyncService(prisma, {} as never, {} as never);
  let repositoryId: string;
  let workflowId: string;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => {
    await database.cleanup();
    const account = await prisma.providerAccount.create({
      data: { displayName: 'GitHub', encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
    });
    const repository = await prisma.repository.create({
      data: {
        name: 'first',
        owner: 'ezrepo',
        providerAccountId: account.id,
        providerRepositoryId: 'first',
        url: 'https://github.test/ezrepo/first',
      },
    });
    repositoryId = repository.id;
    workflowId = (
      await prisma.workflow.create({
        data: { lastSeenAt: new Date(), name: 'CI', providerWorkflowId: 'ci', repositoryId },
      })
    ).id;
  });
  afterAll(async () => {
    await database.cleanup();
    await prisma.$disconnect();
  });

  /** Create a pull request with the supplied runs and return its refreshed status. */
  async function statusFor(headSha: string | null, runs: Array<{ headSha: string; status: 'FAILED' | 'SUCCESS' }>) {
    const now = new Date();
    const pullRequest = await prisma.pullRequest.create({
      data: {
        headSha,
        number: '1',
        providerCreatedAt: now,
        providerPullRequestId: '1',
        providerUpdatedAt: now,
        repositoryId,
        sourceBranch: 'update',
        state: 'OPEN',
        targetBranch: 'main',
        title: 'Update',
        url: 'https://github.test/pull/1',
      },
    });
    await prisma.workflowRun.createMany({
      data: runs.map((run, index) => ({
        ...run,
        displayTitle: 'CI',
        providerCreatedAt: new Date(now.getTime() + index),
        providerRunId: String(index),
        pullRequestId: pullRequest.id,
        repositoryId,
        scopeKey: 'change-request:1',
        url: 'https://github.test/run',
        workflowId,
        workflowName: 'CI',
      })),
    });
    await service.refreshPullRequestWorkflowStatus(pullRequest.id);
    return (await prisma.pullRequest.findUniqueOrThrow({ where: { id: pullRequest.id } })).workflowStatus;
  }

  it.each([
    ['ignores runs of an earlier commit', 'new', [{ headSha: 'old', status: 'SUCCESS' }], 'UNKNOWN'],
    [
      'uses the run of the current commit even when an older commit ran later',
      'new',
      [
        { headSha: 'new', status: 'FAILED' },
        { headSha: 'old', status: 'SUCCESS' },
      ],
      'FAILED',
    ],
    [
      'uses the latest run when the provider reports no commit',
      null,
      [{ headSha: 'old', status: 'SUCCESS' }],
      'SUCCESS',
    ],
  ] as const)('%s', async (_, headSha, runs, expected) => {
    expect(await statusFor(headSha, [...runs])).toBe(expected);
  });
});
