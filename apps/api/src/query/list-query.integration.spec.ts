import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { AppModule } from '../app.module.js';
import { validationOptions } from '../config/http.js';
import { AuthService } from '../modules/auth/auth.service.js';
import { UpdateRequestFixture } from '../modules/update-requests/update-request.fixture.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TestDatabaseService } from '../prisma/test-database.service.js';

/** Conditions and sort orders that the web application sends to each list. */
const lists: Record<string, { orderBy: object; where: object }> = {
  issues: {
    orderBy: [{ providerUpdatedAt: 'desc' }, { id: 'desc' }],
    where: {
      AND: [
        { labels: { some: { label: { normalizedName: 'bug' } } } },
        { OR: [{ number: { contains: 'a' } }, { title: { contains: 'a', mode: 'insensitive' } }] },
        { assignees: { some: { actor: { username: { in: ['a'] } } } }, author: { username: { in: ['a'] } } },
        { repository: { providerAccount: { providerType: { in: ['GITHUB'] } } }, state: { in: ['OPEN'] } },
      ],
    },
  },
  'notification-channels/query': {
    orderBy: [{ updatedAt: 'desc' }],
    where: { enabled: true, type: { in: ['EMAIL'] } },
  },
  'notification-deliveries/query': { orderBy: [{ dueAt: 'asc' }], where: { status: { in: ['PENDING'] } } },
  'provider-accounts': {
    orderBy: [{ lastSyncAt: 'desc' }],
    where: { enabled: true, providerType: { in: ['GITHUB'] } },
  },
  'pull-requests': {
    orderBy: [{ number: 'asc' }],
    where: { draft: false, repositoryId: crypto.randomUUID(), workflowApprovalRequired: true },
  },
  repositories: { orderBy: [{ owner: 'asc' }, { workflowRunRetentionDays: 'asc' }], where: { enabled: true } },
  'security-alerts': {
    orderBy: [{ severity: 'asc' }],
    where: {
      AND: [
        { kind: 'CODE' },
        { location: { equals: 'src/a.ts', path: ['path'] } },
        { repository: { providerAccount: { providerType: { in: ['GITHUB'] } } } },
      ],
    },
  },
  users: { orderBy: [{ username: 'asc' }], where: { role: { in: ['VIEWER'] } } },
  'workflow-runs': {
    orderBy: [{ durationMs: 'desc' }],
    where: {
      OR: [{ displayTitle: { contains: 'a', mode: 'insensitive' } }, { repository: { owner: { contains: 'a' } } }],
    },
  },
  'workflow-runs/needs-attention': { orderBy: [{ completedAt: 'desc' }], where: { durationMs: { gte: 1_000 } } },
};

describe('list queries', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let token: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    prisma = app.get(PrismaService);
    await new TestDatabaseService(prisma).cleanup();
    const { id } = await new UpdateRequestFixture(prisma).createUser('admin', 'SYSTEM_ADMIN');
    token = (await app.get(AuthService).createSession(id)).accessToken;
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  /** Query a list and return the response status. */
  async function query(path: string, options: Record<string, object>): Promise<number> {
    const parameters = new URLSearchParams(
      Object.entries(options).map(([name, value]): [string, string] => [name, JSON.stringify(value)]),
    );
    const response = await fetch(`${await app.getUrl()}/api/v1/${path}?${parameters}`, {
      headers: { authorization: `Bearer ${token}` },
    });
    return response.status;
  }

  it.each(Object.entries(lists))('supports the options of the web application for %s', async (path, options) => {
    expect(await query(path, options)).toBe(200);
  });

  it.each(['issues', 'pull-requests'])('supports texts that look like numbers or booleans for %s', async (path) => {
    for (const text of ['42', 'true', 'null']) {
      const condition = {
        AND: [
          { OR: [{ number: { contains: text } }, { title: { contains: text, mode: 'insensitive' } }] },
          { labels: { some: { label: { normalizedName: text } } } },
        ],
      };
      expect(await query(path, { where: condition })).toBe(200);
      const response = await fetch(`${await app.getUrl()}/api/v1/${path}?search=${text}&labels=${text}`, {
        headers: { authorization: `Bearer ${token}` },
      });
      expect(response.status).toBe(200);
    }
  });

  it.each([...Object.keys(lists), 'package-updates', 'update-requests', 'work-items'])(
    'refuses fields that are not part of %s',
    async (path) => {
      expect(await query(path, { where: { unsupported: 'a' } })).toBe(400);
      expect(await query(path, { orderBy: [{ unsupported: 'asc' }] })).toBe(400);
    },
  );
});
