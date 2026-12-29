import type { Repository } from '../generated/prisma/client.js';
import type { AuthService } from '../modules/auth/auth.service.js';
import { UpdateRequestFixture } from '../modules/update-requests/update-request.fixture.js';
import type { PrismaService } from '../prisma/prisma.service.js';

/** Group row and names of a grouping response. */
export interface GroupByResponse {
  items: (Record<string, unknown> & { _count: { _all: number } })[];
  labels?: Record<string, Record<string, string>>;
}

/** Repositories and accounts that the grouping tests refer to. */
export interface GroupByFixtureIds {
  accounts: { forgejo: string; github: string };
  repositories: { alpha: string; beta: string; numeric: string };
}

/** Creates records with every kind of group value and sends authenticated requests to the API. */
export class GroupByFixture {
  /** Identifiers of the created records. */
  ids!: GroupByFixtureIds;

  /**
   * Initialize GroupByFixture with its required dependencies.
   *
   * @param prisma - Database client of the test database.
   * @param auth - Service that creates sessions.
   * @param baseUrl - Address of the running API.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
    private readonly baseUrl: string,
  ) {}

  /**
   * Create two provider accounts and three repositories.
   *
   * One owner looks like a number, so tests can prove that values keep their type.
   *
   * @returns No return value.
   */
  async createRepositories(): Promise<void> {
    const [github, forgejo] = await Promise.all([
      this.prisma.providerAccount.create({
        data: { displayName: 'Zeta GitHub', encryptedAccessToken: 'encrypted-token', providerType: 'GITHUB' },
      }),
      this.prisma.providerAccount.create({
        data: { displayName: 'Home Forgejo', encryptedAccessToken: 'encrypted-token', providerType: 'FORGEJO' },
      }),
    ]);
    const [alpha, beta, numeric] = await Promise.all([
      this.createRepository('acme', 'alpha', github.id),
      this.createRepository('acme', 'beta', github.id, false),
      this.createRepository('2026', 'numeric', forgejo.id),
    ]);
    this.ids = {
      accounts: { forgejo: forgejo.id, github: github.id },
      repositories: { alpha: alpha.id, beta: beta.id, numeric: numeric.id },
    };
  }

  /**
   * Create synchronization jobs for some repositories.
   *
   * @returns No return value.
   */
  async createJobs(): Promise<void> {
    const { alpha, beta } = this.ids.repositories;
    const requestedAt = new Date();
    await this.prisma.repositorySyncRequest.createMany({
      data: [
        { repositoryId: beta, requestedAt, runAfter: requestedAt, status: 'FAILED' },
        {
          progressPhase: 'SYNCING_ISSUES',
          repositoryId: alpha,
          requestedAt,
          runAfter: requestedAt,
          status: 'RUNNING',
        },
      ],
    });
  }

  /**
   * Create issues, pull requests, and workflow runs with and without optional values.
   *
   * Milestones and branches look like numbers or booleans, so tests can prove that values keep their type.
   *
   * @returns No return value.
   */
  async createWorkItems(): Promise<void> {
    const { accounts, repositories } = this.ids;
    const actor = await this.prisma.providerActor.create({
      data: { providerAccountId: accounts.github, providerActorId: '1', username: 'octocat' },
    });
    const now = new Date();
    for (const [index, repositoryId] of Object.values(repositories).entries()) {
      const shared = {
        providerCreatedAt: now,
        providerUpdatedAt: now,
        repositoryId,
        url: `https://provider.test/items/${index}`,
      };
      for (const [number, milestone, state] of [
        ['1', '2026', 'NEW'],
        ['2', 'true', 'APPROVED'],
        ['3', null, null],
      ] as const)
        await this.prisma.issue.create({
          data: {
            ...shared,
            authorId: index === 0 && milestone ? actor.id : null,
            milestone,
            number,
            providerIssueId: number,
            state: number === '1' ? 'OPEN' : 'CLOSED',
            title: `Issue ${number}`,
            ...(state ? { workItem: { create: { kind: 'ISSUE', repositoryId, state } } } : {}),
          },
        });
      for (const [number, targetBranch] of [
        ['1', 'main'],
        ['2', '2026'],
      ] as const)
        await this.prisma.pullRequest.create({
          data: {
            ...shared,
            authorId: number === '1' ? actor.id : null,
            draft: number === '2',
            number,
            providerPullRequestId: number,
            sourceBranch: `feature-${number}`,
            state: number === '1' ? 'OPEN' : 'MERGED',
            targetBranch,
            title: `Pull request ${number}`,
            workflowStatus: number === '1' ? 'FAILED' : 'SUCCESS',
          },
        });
      const workflow = await this.prisma.workflow.create({
        data: { lastSeenAt: now, name: 'CI', providerWorkflowId: 'ci', repositoryId },
      });
      for (const [run, headBranch, status] of [
        ['1', 'true', 'FAILED'],
        ['2', 'true', 'SUCCESS'],
        ['3', '2026', 'FAILED'],
        ['4', null, 'FAILED'],
        ['5', 'main', 'QUEUED'],
      ] as const)
        await this.prisma.workflowRun.create({
          data: {
            awaitingApproval: run === '5',
            changeRequestState: run === '4' ? 'OPEN' : 'UNKNOWN',
            completedAt: run === '5' ? null : now,
            displayTitle: `Run ${run}`,
            event: headBranch ? 'push' : null,
            headBranch,
            providerCreatedAt: new Date(now.getTime() + Number(run)),
            providerRunId: run,
            repositoryId,
            scopeKey: `branch:${headBranch}`,
            status,
            url: `https://provider.test/runs/${run}`,
            workflowId: workflow.id,
            workflowName: 'CI',
          },
        });
    }
  }

  /**
   * Create package updates and security alerts of every kind.
   *
   * @returns No return value.
   */
  async createUpdatesAndAlerts(): Promise<void> {
    const now = new Date();
    for (const repositoryId of Object.values(this.ids.repositories)) {
      for (const [packageName, updateType, fixesSecurityAlert] of [
        ['2026', 'MAJOR', true],
        ['alpha', 'PATCH', false],
        ['zeta', 'PATCH', true],
      ] as const)
        await this.prisma.packageUpdate.create({
          data: {
            currentVersion: '1.0.0',
            engineBranch: `renovate/${packageName}`,
            fixesSecurityAlert,
            manager: 'npm',
            manifest: 'package.json',
            newVersion: '2.0.0',
            packageName,
            repositoryId,
            updateType,
          },
        });
      for (const [kind, severity, values] of [
        ['DEPENDENCY', 'HIGH', { ecosystem: 'npm', packageName: '2026' }],
        ['CODE', 'LOW', { ruleId: 'true', tool: 'CodeQL' }],
        ['SECRET', 'CRITICAL', { secretType: 'token' }],
      ] as const)
        await this.prisma.securityAlert.create({
          data: {
            ...values,
            kind,
            providerAlertId: '1',
            providerCreatedAt: now,
            providerUpdatedAt: now,
            providerUrl: 'https://provider.test/alerts/1',
            repositoryId,
            severity,
            state: kind === 'SECRET' ? 'RESOLVED' : 'OPEN',
            title: `${kind} alert`,
          },
        });
    }
  }

  /**
   * Create notification channels with a credential and deliveries of an event and a test.
   *
   * @param requestedByUserId - User who requested the test delivery.
   * @returns No return value.
   */
  async createNotifications(requestedByUserId: string): Promise<void> {
    const [mail, chat] = await Promise.all([
      this.prisma.notificationChannel.create({
        data: { encryptedUrl: 'encrypted-address', name: 'Mail', type: 'EMAIL', urgentSeverity: null },
      }),
      this.prisma.notificationChannel.create({
        data: { deliveryMode: 'DAILY', enabled: false, encryptedUrl: 'encrypted-address', name: 'Chat' },
      }),
    ]);
    await this.prisma.notificationDelivery.createMany({
      data: [
        {
          deduplicationKey: 'event',
          eventType: 'WORKFLOW_RUN_FAILED',
          notificationChannelId: mail.id,
          repositoryId: this.ids.repositories.alpha,
          status: 'DELIVERED',
        },
        { deduplicationKey: 'test-1', kind: 'TEST', notificationChannelId: chat.id, requestedByUserId },
        { deduplicationKey: 'test-2', kind: 'TEST', notificationChannelId: mail.id, requestedByUserId },
      ],
    });
  }

  /**
   * Create a user with memberships and a session.
   *
   * @param username - Unique username.
   * @param role - Global role; memberships use the same role.
   * @param repositoryIds - Repositories assigned to the user.
   * @returns The access token of the user.
   */
  async createSession(
    username: string,
    role: 'MANAGER' | 'SYSTEM_ADMIN' | 'VIEWER',
    repositoryIds: string[] = [],
  ): Promise<string> {
    const { id } = await new UpdateRequestFixture(this.prisma).createUser(username, role, repositoryIds);
    return (await this.auth.createSession(id)).accessToken;
  }

  /**
   * Send a read request.
   *
   * @typeParam T - Expected body.
   * @param token - Access token of the user.
   * @param path - Path below the API version with its query.
   * @returns Status and body of the response.
   */
  async get<T>(token: string, path: string): Promise<{ body: T; status: number }> {
    const response = await fetch(`${this.baseUrl}/api/v1/${path}`, { headers: { authorization: `Bearer ${token}` } });
    return { body: (await response.json()) as T, status: response.status };
  }

  /**
   * Request groups in the notation of the Query Kit client.
   *
   * @param token - Access token of the user.
   * @param resource - Resource below the API version.
   * @param field - Grouping field.
   * @param options - Further parameters. Objects are sent as JSON.
   * @returns Status and groups.
   */
  groupBy(
    token: string,
    resource: string,
    field: string,
    options: Record<string, unknown> = {},
  ): Promise<{ body: GroupByResponse; status: number }> {
    return this.get(
      token,
      `${resource}/group-by?${this.parameters({ 'by[0]': field, 'orderBy[_count][_all]': 'desc', ...options })}`,
    );
  }

  /**
   * Read the total of a list.
   *
   * @param token - Access token of the user.
   * @param resource - Resource below the API version.
   * @param options - Filters of the list. Objects are sent as JSON.
   * @returns The number of matching entries.
   * @throws Error - The list refuses the request.
   */
  async total(token: string, resource: string, options: Record<string, unknown> = {}): Promise<number> {
    const { body, status } = await this.get<{ meta: { itemCount: number } }>(
      token,
      `${resource}?${this.parameters({ perPage: 1, ...options })}`,
    );
    if (status !== 200) throw new Error(`The list ${resource} answered with status ${status}.`);
    return body.meta.itemCount;
  }

  /**
   * Create one repository.
   *
   * @param owner - Owner on the provider.
   * @param name - Name on the provider.
   * @param providerAccountId - Account that tracks the repository.
   * @param enabled - Whether the repository is synchronized.
   * @returns The persisted repository.
   */
  private createRepository(
    owner: string,
    name: string,
    providerAccountId: string,
    enabled = true,
  ): Promise<Repository> {
    return this.prisma.repository.create({
      data: {
        enabled,
        name,
        owner,
        providerAccountId,
        providerRepositoryId: `${owner}-${name}`,
        url: `https://provider.test/${owner}/${name}`,
      },
    });
  }

  /**
   * Encode query parameters.
   *
   * @param options - Parameters by name. Objects become JSON.
   * @returns Query text without the question mark.
   */
  private parameters(options: Record<string, unknown>): string {
    return new URLSearchParams(
      Object.entries(options).map(([name, value]): [string, string] => [
        name,
        typeof value === 'object' ? JSON.stringify(value) : String(value),
      ]),
    ).toString();
  }
}
