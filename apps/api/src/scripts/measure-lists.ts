import 'reflect-metadata';

import { stdout } from 'node:process';

import { ValidationPipe, VersioningType } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';

import { AppModule } from '../app.module.js';
import { parseQueryString, validationOptions } from '../config/http.js';
import { groupResources } from '../grouping/group-resources.js';
import { AuthService } from '../modules/auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TestDatabaseService } from '../prisma/test-database.service.js';

/** Longest accepted duration of one request in milliseconds. */
const limitMs = 1_000;
const repetitions = 3;
const now = `now() - n * interval '1 minute'`;

/** Statements that create 100 repositories and 10,000 invented entries for every long list. */
const statements = [
  `INSERT INTO provider_accounts (id, "updatedAt", "displayName", "encryptedAccessToken", "providerType")
   SELECT gen_random_uuid(), now(), 'Account ' || type, 'invalid', type::"ProviderType"
   FROM unnest(ARRAY['GITHUB', 'GITLAB', 'FORGEJO', 'GITEA']) AS type`,
  `INSERT INTO repositories (id, "updatedAt", "providerRepositoryId", owner, name, url, "providerAccountId")
   SELECT gen_random_uuid(), now(), n, 'owner-' || n % 10, 'repository-' || n, 'https://provider.test/' || n, account.id
   FROM generate_series(0, 99) AS n
   JOIN (SELECT id, row_number() OVER () - 1 AS position FROM provider_accounts) AS account ON position = n % 4`,
  `CREATE TEMP TABLE seed AS
   SELECT n, repository.id AS "repositoryId", repository."providerAccountId"
   FROM generate_series(0, 9999) AS n
   JOIN (SELECT id, "providerAccountId", row_number() OVER (ORDER BY id) - 1 AS position FROM repositories)
     AS repository ON position = n % 100`,
  `INSERT INTO repository_sync_requests (id, "updatedAt", "requestedAt", "runAfter", status, "repositoryId")
   SELECT gen_random_uuid(), now(), now(), now(), 'FAILED', "repositoryId" FROM seed WHERE n < 60`,
  `INSERT INTO provider_actors (id, "updatedAt", "providerActorId", username, "providerAccountId")
   SELECT gen_random_uuid(), now(), n, 'author-' || n, "providerAccountId" FROM seed WHERE n < 200`,
  `INSERT INTO issues (id, "updatedAt", "providerIssueId", number, title, state, url, "providerCreatedAt",
     "providerUpdatedAt", milestone, "repositoryId", "authorId")
   SELECT gen_random_uuid(), now(), n, n, 'Issue ' || n, (ARRAY['OPEN', 'CLOSED'])[n % 3 % 2 + 1]::"IssueState",
     'https://provider.test/issues/' || n, ${now}, ${now}, CASE WHEN n % 5 > 0 THEN 'v' || n % 20 END, "repositoryId",
     (SELECT id FROM provider_actors WHERE "providerActorId" = (seed.n % 200)::text)
   FROM seed`,
  `INSERT INTO pull_requests (id, "updatedAt", "providerPullRequestId", number, title, state, draft, "sourceBranch",
     "targetBranch", url, "providerCreatedAt", "providerUpdatedAt", "workflowStatus", "repositoryId", "authorId")
   SELECT gen_random_uuid(), now(), n, n, 'Pull request ' || n,
     (ARRAY['OPEN', 'CLOSED', 'MERGED'])[n % 3 + 1]::"PullRequestState", n % 4 = 0, 'feature-' || n,
     (ARRAY['main', 'develop'])[n % 2 + 1], 'https://provider.test/pulls/' || n, ${now}, ${now},
     (ARRAY['SUCCESS', 'FAILED', 'PENDING'])[n % 3 + 1]::"PullRequestWorkflowStatus", "repositoryId",
     (SELECT id FROM provider_actors WHERE "providerActorId" = (seed.n % 200)::text)
   FROM seed`,
  `INSERT INTO work_items (id, "updatedAt", kind, state, "repositoryId", "issueId")
   SELECT gen_random_uuid(), now(), 'ISSUE',
     (ARRAY['NEW', 'APPROVED', 'IN_PROGRESS', 'DONE'])[number::int % 4 + 1]::"WorkItemState", "repositoryId", id
   FROM issues WHERE number::int % 2 = 0`,
  `INSERT INTO work_items (id, "updatedAt", kind, state, "repositoryId", "pullRequestId")
   SELECT gen_random_uuid(), now(), 'PULL_REQUEST', 'IN_REVIEW', "repositoryId", id
   FROM pull_requests WHERE number::int % 2 = 0`,
  `INSERT INTO workflows (id, "updatedAt", "providerWorkflowId", name, "lastSeenAt", "repositoryId")
   SELECT gen_random_uuid(), now(), n, 'Workflow ' || n / 100, now(), "repositoryId" FROM seed WHERE n < 300`,
  `INSERT INTO workflow_runs (id, "updatedAt", "providerRunId", "workflowName", "displayTitle", url,
     "providerCreatedAt", "completedAt", "durationMs", status, "awaitingApproval", event, "headBranch", "scopeKey",
     "workflowId", "repositoryId")
   SELECT gen_random_uuid(), now(), n, workflow.name, 'Run ' || n, 'https://provider.test/runs/' || n, ${now},
     CASE WHEN n % 10 > 0 THEN ${now} END, n * 10,
     (CASE WHEN n % 10 = 0 THEN 'QUEUED' WHEN n % 3 = 0 THEN 'FAILED' ELSE 'SUCCESS' END)::"WorkflowRunStatus",
     n % 10 = 0, 'push', 'branch-' || n, 'branch:branch-' || n, workflow.id, seed."repositoryId"
   FROM seed
   JOIN workflows AS workflow
     ON workflow."repositoryId" = seed."repositoryId" AND workflow.name = 'Workflow ' || n / 100 % 3`,
  `INSERT INTO package_updates (id, "updatedAt", manager, manifest, "packageName", "currentVersion", "newVersion",
     "updateType", "engineBranch", "fixesSecurityAlert", "repositoryId")
   SELECT gen_random_uuid(), now(), 'npm', 'package-' || n || '.json', 'package-' || n % 500, '1.0.0', '2.0.0',
     (ARRAY['MAJOR', 'MINOR', 'PATCH'])[n % 3 + 1]::"PackageUpdateType", 'renovate/' || n, n % 10 = 0, "repositoryId"
   FROM seed`,
  `INSERT INTO security_alerts (id, "updatedAt", kind, state, severity, "providerAlertId", title, "providerCreatedAt",
     "providerUpdatedAt", "providerUrl", "packageName", ecosystem, "ruleId", tool, "secretType", "repositoryId")
   SELECT gen_random_uuid(), now(), (ARRAY['DEPENDENCY', 'CODE', 'SECRET'])[n % 3 + 1]::"SecurityAlertKind",
     (ARRAY['OPEN', 'RESOLVED'])[n % 2 + 1]::"SecurityAlertState",
     (ARRAY['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'])[n % 4 + 1]::"SecurityAlertSeverity", n, 'Alert ' || n, ${now}, ${now},
     'https://provider.test/alerts/' || n, 'package-' || n % 500, 'npm', 'rule-' || n % 100, 'scanner',
     'token-' || n % 10, "repositoryId"
   FROM seed`,
  `INSERT INTO notification_channels (id, "updatedAt", name)
   SELECT gen_random_uuid(), now(), 'Channel ' || n FROM generate_series(0, 19) AS n`,
  `INSERT INTO notification_deliveries (id, "createdAt", "updatedAt", "eventType", "deduplicationKey", status,
     "notificationChannelId", "repositoryId")
   SELECT gen_random_uuid(), ${now}, now(), 'WORKFLOW_RUN_FAILED', n, 'DELIVERED',
     (SELECT id FROM notification_channels WHERE name = 'Channel ' || seed.n % 20), "repositoryId"
   FROM seed`,
  `INSERT INTO users (id, "updatedAt", username, "passwordHash", role)
   SELECT gen_random_uuid(), now(), 'user-' || n, 'invalid', 'VIEWER' FROM generate_series(0, 99) AS n`,
  `INSERT INTO users (id, "updatedAt", username, "passwordHash", role)
   SELECT gen_random_uuid(), now(), username, 'invalid', role::"UserRole"
   FROM (VALUES ('admin', 'SYSTEM_ADMIN'), ('manager', 'MANAGER')) AS entry (username, role)`,
  `INSERT INTO repository_memberships (id, "updatedAt", role, "userId", "repositoryId")
   SELECT gen_random_uuid(), now(), 'MANAGER', "user".id, repositories.id
   FROM users AS "user", repositories WHERE username = 'manager'`,
  `DROP TABLE seed`,
  `ANALYZE`,
];

/** One measured request. */
interface Measurement {
  durationMs: number;
  name: string;
}

/**
 * Create the invented entries in one transaction, because the temporary table belongs to one connection.
 *
 * @param prisma - Database client of the emptied database.
 * @returns A promise that resolves when all entries exist.
 */
async function seed(prisma: PrismaService): Promise<void> {
  await prisma.$transaction(
    statements.map((statement) => prisma.$executeRawUnsafe(statement)),
    { isolationLevel: 'ReadCommitted' },
  );
}

/**
 * Measure all lists with their first, last, and largest page, and every group request.
 *
 * @param baseUrl - Address of the running API.
 * @param role - Name of the user in the results.
 * @param token - Access token of the user.
 * @returns The slowest duration of every request.
 * @throws Error - A request fails.
 */
async function measure(baseUrl: string, role: string, token: string): Promise<Measurement[]> {
  const measurements: Measurement[] = [];
  /**
   * Repeat one request and keep its longest duration.
   *
   * @param path - Path below the API version with its query.
   * @returns The answer of the list.
   * @throws Error - The request fails.
   */
  const request = async (path: string): Promise<{ items: unknown[]; meta?: { itemCount: number } }> => {
    let result: { items: unknown[]; meta?: { itemCount: number } } = { items: [] };
    let durationMs = 0;
    for (let repetition = 0; repetition < repetitions; repetition += 1) {
      const start = performance.now();
      const response = await fetch(`${baseUrl}/api/v1/${path}`, { headers: { authorization: `Bearer ${token}` } });
      result = (await response.json()) as typeof result;
      durationMs = Math.max(durationMs, performance.now() - start);
      if (!response.ok) throw new Error(`${path} answered with status ${response.status}.`);
    }
    measurements.push({ durationMs, name: `${role} ${path.split('&')[0]}` });
    return result;
  };
  for (const [resource, fields] of Object.entries(groupResources)) {
    if (role !== 'admin' && ['provider-accounts', 'users'].includes(resource)) continue;
    const total = (await request(`${resource}?page=1&perPage=25`)).meta?.itemCount ?? 0;
    await request(`${resource}?page=${Math.max(1, Math.ceil(total / 25))}&perPage=25`);
    await request(`${resource}?perPage=100`);
    for (const field of fields)
      await request(`${resource}/group-by?by[0]=${field}&orderBy[_count][_all]=desc&take=100`);
  }
  return measurements;
}

/**
 * Fill an empty test database, measure every list, and print the slowest requests.
 *
 * @returns A promise that resolves when the operation completes.
 * @throws Error - The database is no test database, or a request is slower than the limit.
 */
async function main(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: ['error'] });
  app.set('query parser', parseQueryString);
  app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe(validationOptions));
  const prisma = app.get(PrismaService);
  // This refuses every database whose name does not end in `_test`.
  await new TestDatabaseService(prisma).cleanup();
  await seed(prisma);
  try {
    await app.listen(0, '127.0.0.1');
    const measurements: Measurement[] = [];
    for (const role of ['admin', 'manager']) {
      const { id } = await prisma.user.findUniqueOrThrow({ select: { id: true }, where: { username: role } });
      const { accessToken } = await app.get(AuthService).createSession(id);
      measurements.push(...(await measure(await app.getUrl(), role, accessToken)));
    }
    measurements.sort((first, second) => second.durationMs - first.durationMs);
    for (const { durationMs, name } of measurements) stdout.write(`${Math.round(durationMs)} ms\t${name}\n`);
    const slow = measurements.filter(({ durationMs }) => durationMs >= limitMs);
    stdout.write(`${measurements.length} requests, ${slow.length} slower than ${limitMs} ms\n`);
    if (slow.length) process.exitCode = 1;
  } finally {
    await app.close();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${error instanceof Error ? error.message : 'Measurement failed.'}\n`);
  process.exitCode = 1;
});
