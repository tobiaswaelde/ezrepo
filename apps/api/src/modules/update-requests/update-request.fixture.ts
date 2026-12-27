import type { PackageUpdate, Prisma, Repository, User } from '../../generated/prisma/client.js';
import type { PrismaService } from '../../prisma/prisma.service.js';

/** Creates the database records that tests of update requests share. */
export class UpdateRequestFixture {
  /**
   * Initialize UpdateRequestFixture with its required dependencies.
   *
   * @param prisma - Database client of the test database.
   */
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Create a GitHub repository that permits updates and has a runner and a checked pull request.
   *
   * @param name - Repository name, also used as provider identifier.
   * @param overrides - Repository fields that differ from the default.
   * @returns The persisted repository.
   */
  async createRepository(
    name: string,
    overrides: Partial<Prisma.RepositoryUncheckedCreateInput> = {},
  ): Promise<Repository> {
    const account =
      (await this.prisma.providerAccount.findFirst({ where: { providerType: 'GITHUB' } })) ??
      (await this.prisma.providerAccount.create({
        data: { displayName: 'GitHub', encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
      }));
    const repository = await this.prisma.repository.create({
      data: {
        name,
        owner: 'ezrepo',
        providerAccountId: account.id,
        providerRepositoryId: name,
        updatesEnabled: true,
        url: `https://github.test/ezrepo/${name}`,
        ...overrides,
      },
    });
    await this.prisma.runner.create({
      data: {
        lastSeenAt: new Date(),
        name: `runner-${name}`,
        repositories: { create: { repairRules: [], repositoryId: repository.id } },
        tokenHash: name.padEnd(64, '0'),
        tokenPrefix: 'ezrepo_runner_',
      },
    });
    await this.createPullRequest(repository.id, '1', 'a'.repeat(40), ['SUCCESS']);
    return repository;
  }

  /**
   * Create an open pull request with one workflow run per status for its head commit.
   *
   * @param repositoryId - Local identifier of the repository.
   * @param number - Pull request number.
   * @param headSha - Head commit of the pull request.
   * @param statuses - Status of each workflow run.
   * @returns The local identifier of the pull request.
   */
  async createPullRequest(
    repositoryId: string,
    number: string,
    headSha: string,
    statuses: Prisma.WorkflowRunUncheckedCreateInput['status'][] = [],
  ): Promise<string> {
    const now = new Date();
    const pullRequest = await this.prisma.pullRequest.create({
      data: {
        headSha,
        number,
        providerCreatedAt: now,
        providerPullRequestId: number,
        providerUpdatedAt: now,
        repositoryId,
        sourceBranch: `branch-${number}`,
        state: 'OPEN',
        targetBranch: 'main',
        title: `Pull request ${number}`,
        url: `https://github.test/pull/${number}`,
        workflowStatus: statuses.length === 0 ? 'UNKNOWN' : statuses.includes('FAILED') ? 'FAILED' : 'SUCCESS',
      },
    });
    for (const [index, status] of statuses.entries()) {
      const workflow = await this.prisma.workflow.upsert({
        create: { lastSeenAt: now, name: `CI ${index}`, providerWorkflowId: `ci-${index}`, repositoryId },
        update: {},
        where: { repositoryId_providerWorkflowId: { providerWorkflowId: `ci-${index}`, repositoryId } },
      });
      await this.prisma.workflowRun.create({
        data: {
          displayTitle: 'CI',
          headSha,
          providerCreatedAt: now,
          providerRunId: `${number}-${headSha.slice(0, 7)}-${index}`,
          pullRequestId: pullRequest.id,
          repositoryId,
          scopeKey: `change-request:${number}`,
          status,
          url: `https://github.test/runs/${number}-${index}`,
          workflowId: workflow.id,
          workflowName: `CI ${index}`,
        },
      });
    }
    return pullRequest.id;
  }

  /**
   * Create an available package update.
   *
   * @param repositoryId - Local identifier of the repository.
   * @param packageName - Name of the package.
   * @param overrides - Fields that differ from the default patch update.
   * @returns The persisted package update.
   */
  createPackageUpdate(
    repositoryId: string,
    packageName: string,
    overrides: Partial<Prisma.PackageUpdateUncheckedCreateInput> = {},
  ): Promise<PackageUpdate> {
    return this.prisma.packageUpdate.create({
      data: {
        currentVersion: '1.0.0',
        engineBranch: `renovate/${packageName}`,
        manager: 'npm',
        manifest: 'package.json',
        newVersion: '1.0.1',
        packageName,
        repositoryId,
        updateType: 'PATCH',
        ...overrides,
      },
    });
  }

  /**
   * Create a user with one membership per repository.
   *
   * @param username - Unique username.
   * @param role - Global role; memberships use the same role.
   * @param repositoryIds - Repositories assigned to the user.
   * @returns The persisted user.
   */
  createUser(
    username: string,
    role: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER',
    repositoryIds: string[] = [],
  ): Promise<User> {
    const membershipRole = role === 'VIEWER' ? 'VIEWER' : 'MANAGER';
    return this.prisma.user.create({
      data: {
        passwordHash: 'hash',
        repositoryMemberships: {
          create: repositoryIds.map((repositoryId) => ({ repositoryId, role: membershipRole })),
        },
        role,
        username,
      },
    });
  }
}
