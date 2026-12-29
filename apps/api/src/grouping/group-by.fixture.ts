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
