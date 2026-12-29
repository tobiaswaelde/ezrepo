import { ValidationPipe, VersioningType } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';

import { AppModule } from '../app.module.js';
import { parseQueryString, validationOptions } from '../config/http.js';
import { AuthService } from '../modules/auth/auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TestDatabaseService } from '../prisma/test-database.service.js';
import { GroupByFixture } from './group-by.fixture.js';

/** Grouping fields of every resource. */
const workflowRunFields = [
  'changeRequestState',
  'event',
  'headBranch',
  'providerType',
  'repositoryId',
  'status',
  'workflowId',
];
const resources: Record<string, string[]> = {
  issues: ['authorId', 'milestone', 'providerType', 'repositoryId', 'state', 'workItemState'],
  'jobs/repository-sync': ['progressPhase', 'providerAccountId', 'providerType', 'status'],
  'notification-channels/query': ['deliveryMode', 'enabled', 'type', 'urgentSeverity'],
  'notification-deliveries/query': [
    'eventType',
    'kind',
    'notificationChannelId',
    'repositoryId',
    'requestedByUserId',
    'status',
  ],
  'package-updates': [
    'fixesSecurityAlert',
    'manager',
    'packageName',
    'providerType',
    'repositoryId',
    'state',
    'updateType',
  ],
  'provider-accounts': ['enabled', 'providerType'],
  'pull-requests': [
    'authorId',
    'draft',
    'providerType',
    'repositoryId',
    'state',
    'targetBranch',
    'workflowStatus',
    'workItemState',
  ],
  repositories: ['enabled', 'owner', 'providerAccountId', 'providerType', 'updatesEnabled'],
  'security-alerts': [
    'ecosystem',
    'packageName',
    'providerType',
    'repositoryId',
    'ruleId',
    'secretType',
    'severity',
    'state',
    'tool',
  ],
  users: ['authProvider', 'role'],
  'workflow-runs': workflowRunFields,
  'workflow-runs/awaiting-approval': workflowRunFields.filter((field) => field !== 'status'),
  'workflow-runs/needs-attention': workflowRunFields,
};
/** Lists that refuse users who are not system administrators. */
const refusedResources = ['provider-accounts', 'users'];
const fields = Object.entries(resources).flatMap(([resource, names]) => names.map((name) => [resource, name] as const));

describe('group-by', () => {
  let app: NestExpressApplication;
  let fixture: GroupByFixture;
  let prisma: PrismaService;
  let admin: string;
  let manager: string;
  let viewer: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication<NestExpressApplication>();
    app.set('query parser', parseQueryString);
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    prisma = app.get(PrismaService);
    await new TestDatabaseService(prisma).cleanup();
    fixture = new GroupByFixture(prisma, app.get(AuthService), await app.getUrl());
    await fixture.createRepositories();
    await fixture.createJobs();
    await fixture.createWorkItems();
    await fixture.createUpdatesAndAlerts();
    admin = await fixture.createSession('admin', 'SYSTEM_ADMIN');
    manager = await fixture.createSession('manager', 'MANAGER', [
      fixture.ids.repositories.beta,
      fixture.ids.repositories.numeric,
    ]);
    await fixture.createNotifications(
      (await prisma.user.findUniqueOrThrow({ select: { id: true }, where: { username: 'admin' } })).id,
    );
    viewer = await fixture.createSession('viewer', 'VIEWER', [fixture.ids.repositories.alpha]);
  });
  afterAll(async () => {
    await new TestDatabaseService(prisma).cleanup();
    await app.close();
  });

  describe.each(fields)('%s by %s', (resource, field) => {
    it.each(['admin', 'manager'])('counts and selects the same entries as the list for %s', async (user) => {
      const token = user === 'admin' ? admin : manager;
      const { body, status } = await fixture.groupBy(token, resource, field);
      if (user === 'manager' && refusedResources.includes(resource)) {
        expect(status).toBe(403);
        return;
      }
      expect(status).toBe(200);
      const total = await fixture.total(token, resource);
      expect(body.items.reduce((sum, item) => sum + item._count._all, 0)).toBe(total);
      // The delivery history of other users than system administrators is empty.
      expect(total > 0).toBe(user === 'admin' || resource !== 'notification-deliveries/query');

      for (const item of body.items) {
        const where = { AND: [{}, { [field]: { equals: item[field] } }] };
        expect(await fixture.total(token, resource, { where })).toBe(item._count._all);
      }
    });

    it('names related records and nothing else', async () => {
      const { body } = await fixture.groupBy(admin, resource, field);
      const values = body.items.map((item) => item[field]).filter((value) => value !== null);
      if (!field.endsWith('Id') || field === 'ruleId') expect(body).not.toHaveProperty('labels');
      else expect(Object.keys(body.labels?.[field] ?? {}).sort()).toEqual([...values].sort());
    });
  });

  it('answers with the documented shape and sorts names instead of identifiers', async () => {
    const { github, forgejo } = fixture.ids.accounts;
    const { body } = await fixture.get(
      admin,
      'repositories/group-by?by[]=providerAccountId&orderBy[providerAccountId]=asc&_count[_all]=true&take=2&skip=0',
    );
    expect(body).toEqual({
      items: [
        { _count: { _all: 1 }, providerAccountId: forgejo },
        { _count: { _all: 2 }, providerAccountId: github },
      ],
      labels: { providerAccountId: { [forgejo]: 'Home Forgejo', [github]: 'Zeta GitHub' } },
    });
  });

  it.each([
    ['owner', 'asc', ['2026', 'acme']],
    ['owner', 'desc', ['acme', '2026']],
    ['providerType', 'asc', ['GITHUB', 'FORGEJO']],
    ['providerType', 'desc', ['FORGEJO', 'GITHUB']],
  ])('orders the groups of %s %s', async (field, direction, expected) => {
    const { body } = await fixture.get<{ items: Record<string, unknown>[] }>(
      admin,
      `repositories/group-by?by=${field}&orderBy[${field}]=${direction}`,
    );
    expect(body.items.map((item) => item[field])).toEqual(expected);
  });

  it.each(['owner', 'providerAccountId', 'providerType'])('pages the groups of %s without repeats', async (field) => {
    const { body: all } = await fixture.groupBy(admin, 'repositories', field);
    const pages = await Promise.all(
      all.items.map(async (_, skip) => (await fixture.groupBy(admin, 'repositories', field, { skip, take: 1 })).body),
    );
    expect(pages.flatMap((page) => page.items)).toEqual(all.items);
  });

  it('applies filters and the search of the list', async () => {
    const where = { providerType: { equals: 'GITHUB' }, enabled: { equals: true } };
    const filtered = await fixture.groupBy(admin, 'repositories', 'owner', { where });
    expect(filtered.body.items).toEqual([{ _count: { _all: 1 }, owner: 'acme' }]);
    const searched = await fixture.groupBy(admin, 'repositories', 'owner', { search: '2026' });
    expect(searched.body.items).toEqual([{ _count: { _all: 1 }, owner: '2026' }]);
    expect(await fixture.total(admin, 'repositories', { search: '2026' })).toBe(1);
  });

  it('keeps the type of values that look like numbers or booleans and lists entries without a value last', async () => {
    const { body } = await fixture.get<{ items: Record<string, unknown>[] }>(
      admin,
      'issues/group-by?by=milestone&orderBy[milestone]=desc',
    );
    expect(body.items.map(({ milestone }) => milestone)).toEqual(['true', '2026', null]);
  });

  it('counts only the latest run of a workflow as a run that needs attention', async () => {
    const { body } = await fixture.groupBy(viewer, 'workflow-runs/needs-attention', 'headBranch');
    expect(body.items.map(({ headBranch }) => headBranch).sort()).toEqual(['2026', null]);
  });

  it('groups repositories without a job on their own and leaves out disabled repositories', async () => {
    const { body } = await fixture.groupBy(admin, 'jobs/repository-sync', 'status');
    expect(body.items).toEqual([
      { _count: { _all: 1 }, status: 'RUNNING' },
      { _count: { _all: 1 }, status: null },
    ]);
  });

  it('lists only current runs that wait for an approval and does not group them by status', async () => {
    const { body } = await fixture.groupBy(viewer, 'workflow-runs/awaiting-approval', 'headBranch');
    expect(body.items).toEqual([expect.objectContaining({ headBranch: 'main' })]);
    expect(await fixture.total(viewer, 'workflow-runs/awaiting-approval', { search: 'missing' })).toBe(0);
    expect((await fixture.groupBy(viewer, 'workflow-runs/awaiting-approval', 'status')).status).toBe(400);
  });

  it('lists the same approvals as the dashboard for every user', async () => {
    const outsider = await fixture.createSession('outsider', 'VIEWER', []);
    for (const [token, visible] of [
      [admin, true],
      [viewer, true],
      [outsider, false],
    ] as const) {
      const queue = await fixture.get<{ items: Array<{ id: string; reviewUrl: string | null }> }>(
        token,
        'workflow-runs/awaiting-approval?fields=id,reviewUrl',
      );
      const dashboard = await fixture.get<Array<{ id: string; reviewUrl: string | null }>>(
        token,
        'dashboard/awaiting-approval',
      );
      expect(queue.body.items.length > 0).toBe(visible);
      expect(queue.body.items).toEqual(dashboard.body.map(({ id, reviewUrl }) => ({ id, reviewUrl })));
    }
    expect(await fixture.total(viewer, 'workflow-runs/awaiting-approval', { search: 'github' })).toBe(1);
  });

  it('combines two levels and applies the label filter of the list', async () => {
    const where = { AND: [{ repositoryId: { equals: fixture.ids.repositories.alpha } }, { state: 'CLOSED' }] };
    const { body } = await fixture.groupBy(admin, 'issues', 'workItemState', { where });
    expect(body.items).toEqual(
      expect.arrayContaining([
        { _count: { _all: 1 }, workItemState: 'APPROVED' },
        { _count: { _all: 1 }, workItemState: null },
      ]),
    );
    expect(await fixture.groupBy(admin, 'issues', 'state', { labels: 'missing' })).toEqual({
      body: { items: [] },
      status: 200,
    });
  });

  it('limits the groups of alerts to the kind of the page and to users with access', async () => {
    const where = { kind: { equals: 'CODE' } };
    const { body } = await fixture.groupBy(manager, 'security-alerts', 'tool', { where });
    expect(body.items).toEqual([{ _count: { _all: 2 }, tool: 'CodeQL' }]);
    expect((await fixture.groupBy(viewer, 'security-alerts', 'severity')).status).toBe(403);
  });

  it('offers the security value of updates only to users with access to alerts', async () => {
    const denied = await fixture.groupBy(viewer, 'package-updates', 'fixesSecurityAlert');
    const unknown = await fixture.groupBy(viewer, 'package-updates', 'unknown');
    expect(denied).toEqual(unknown);
    expect(denied.status).toBe(400);

    const membership = { repositoryId: fixture.ids.repositories.alpha, role: 'VIEWER' as const };
    const { id } = await prisma.user.findUniqueOrThrow({ where: { username: 'manager' } });
    await prisma.repositoryMembership.create({ data: { ...membership, userId: id } });
    const { body } = await fixture.groupBy(manager, 'package-updates', 'fixesSecurityAlert', {
      'orderBy[_count][_all]': 'asc',
    });
    expect(body.items).toEqual([
      { _count: { _all: 1 }, fixesSecurityAlert: false },
      { _count: { _all: 2 }, fixesSecurityAlert: true },
      { _count: { _all: 3 }, fixesSecurityAlert: null },
    ]);
  });

  it.each([
    ['notification-channels/query', ['type', 'encryptedUrl', 'urlScheme']],
    ['provider-accounts', ['providerType', 'encryptedAccessToken', 'baseUrl', 'displayName']],
    ['users', ['role', 'passwordHash', 'oidcSubject', 'username']],
  ])('groups %s without addresses and credentials', async (resource, [allowed, ...hidden]) => {
    expect(JSON.stringify((await fixture.groupBy(admin, resource, allowed!)).body)).not.toContain('encrypted');
    for (const field of hidden) expect((await fixture.groupBy(admin, resource, field)).status).toBe(400);
  });

  it('does not reveal groups of repositories without access', async () => {
    const { body } = await fixture.groupBy(viewer, 'repositories', 'providerAccountId');
    expect(body.items).toEqual([{ _count: { _all: 1 }, providerAccountId: fixture.ids.accounts.github }]);
    expect(JSON.stringify(body)).not.toContain('Forgejo');
  });

  it.each([
    'by=url',
    'by=constructor',
    'by=owner&by=enabled',
    'by=owner&orderBy[name]=asc',
    'by=owner&orderBy[owner]=up',
    'by=owner&take=0',
    'by=owner&having[owner]=a',
    'by=owner&where={"members":"a"}',
    'by=owner&where={"providerType":"SVN"}',
    'by=owner&where={',
    '',
  ])('refuses the request %j', async (query) => {
    expect((await fixture.get(admin, `repositories/group-by?${query}`)).status).toBe(400);
  });

  it('keeps nested and repeated parameters of other requests', async () => {
    for (const query of ['where[enabled]=true', 'where={"enabled":true}'])
      expect((await fixture.get<{ meta: object }>(admin, `repositories?${query}`)).body.meta).toMatchObject({
        itemCount: 2,
      });
    const labels = Array.from({ length: 30 }, (_, index) => `labels=${index}`).join('&');
    expect((await fixture.get(admin, `issues?${labels}`)).status).toBe(200);
  });
});
