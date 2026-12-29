import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard } from '@nestjs/throttler';

import { AppModule } from '../../app.module.js';
import { validationOptions } from '../../config/http.js';
import type { User } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { type ApiTokenPermission, apiTokenPermissions } from './api-token-permissions.js';
import { ApiTokenService } from './api-token.service.js';

const runnerPermissions = apiTokenPermissions.filter((permission) => permission.startsWith('runner:'));
const taskPermissions: ApiTokenPermission[] = ['runner:labels', 'runner:merge', 'runner:agent'];

/** Every route that accepts API tokens, with the permissions of which one is sufficient. */
const openRoutes: Record<string, readonly ApiTokenPermission[]> = {
  'GET /issues': ['work-items:read'],
  'GET /issues/filter-options': ['work-items:read'],
  'GET /issues/summary': ['work-items:read'],
  'GET /issues/:id': ['work-items:read'],
  'GET /package-updates': ['packages:read'],
  'GET /package-updates/overview': ['packages:read'],
  'GET /pull-requests': ['work-items:read'],
  'GET /pull-requests/filter-options': ['work-items:read'],
  'GET /pull-requests/summary': ['work-items:read'],
  'GET /pull-requests/:id': ['work-items:read'],
  'GET /repositories': ['repositories:read'],
  'GET /repositories/:id': ['repositories:read'],
  'GET /runner/repositories': runnerPermissions,
  'GET /security-alerts': ['security-alerts:read'],
  'GET /security-alerts/filter-options': ['security-alerts:read'],
  'GET /security-alerts/summary': ['security-alerts:read'],
  'GET /security-alerts/:id': ['security-alerts:read'],
  'GET /update-requests': ['packages:read'],
  'GET /update-requests/:id': ['packages:read'],
  'GET /work-items': ['work-items:read'],
  'GET /work-items/summary': ['work-items:read'],
  'GET /work-items/:id': ['work-items:read'],
  'GET /work-items/:id/comments': ['work-items:read'],
  'GET /workflow-runs': ['workflow-runs:read'],
  'GET /workflow-runs/needs-attention': ['workflow-runs:read'],
  'POST /runner/jobs/claim': ['runner:packages'],
  'POST /runner/jobs/:id/heartbeat': ['runner:packages'],
  'POST /runner/jobs/:id/result': ['runner:packages'],
  'POST /runner/work-item-tasks/claim': taskPermissions,
  'POST /runner/work-item-tasks/:id/heartbeat': taskPermissions,
  'POST /runner/work-item-tasks/:id/result': taskPermissions,
  'PUT /runner/repositories/:id/inventory': ['runner:packages'],
};

/** Routes without authentication or with their own; they ignore API tokens. */
const publicRoutes = [
  /^GET \/api\/health$/,
  /^(?:GET|POST) \/auth\/(?:signin|setup|setup-status)$/,
  /^(?:GET|POST) \/auth\/oidc\/(?:status|start|callback|exchange)$/,
  /^GET \/provider-accounts\/oauth\/callback$/,
  /^POST (?:\/api)?\/webhooks\/(?:github|gitlab|forgejo|gitea)\/:repositoryId$/,
];

interface RouterLayer {
  route?: { methods: Record<string, boolean>; path: string };
}

describe('routes for API tokens', () => {
  let app: INestApplication;
  let db: PrismaService;
  let tokens: ApiTokenService;
  let fixture: UpdateRequestFixture;
  let admin: User;
  let routes: string[];
  let first: string;
  let second: string;
  let runnerId: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    jest.spyOn(ThrottlerGuard.prototype, 'canActivate').mockResolvedValue(true);
    app = module.createNestApplication({ logger: false });
    app.enableVersioning({ defaultVersion: '1', type: VersioningType.URI });
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe(validationOptions));
    await app.listen(0, '127.0.0.1');
    db = app.get(PrismaService);
    tokens = app.get(ApiTokenService);
    fixture = new UpdateRequestFixture(db);
    const { router } = app.getHttpAdapter().getInstance() as { router: { stack: RouterLayer[] } };
    routes = router.stack.flatMap(({ route }) =>
      route
        ? Object.keys(route.methods).map((method) => `${method.toUpperCase()} ${route.path.replace(/^\/api\/v1/, '')}`)
        : [],
    );
  });
  beforeEach(async () => {
    await new TestDatabaseService(db).cleanup();
    first = (await fixture.createRepository('first')).id;
    second = (await fixture.createRepository('second')).id;
    admin = await fixture.createUser('admin', 'SYSTEM_ADMIN');
    runnerId = (await db.runner.create({ data: { name: 'Server' } })).id;
    await db.runnerRepository.updateMany({ data: { runnerId } });
  });
  afterAll(async () => {
    jest.restoreAllMocks();
    await new TestDatabaseService(db).cleanup();
    await app.close();
  });

  /** Create a token of the administrator. */
  async function issue(permissions: ApiTokenPermission[], repositoryIds: string[] = []): Promise<string> {
    const created = await tokens.create(admin, {
      allRepositories: repositoryIds.length === 0,
      name: 'Test',
      permissions,
      repositoryIds,
      runnerId: permissions.some((permission) => permission.startsWith('runner:')) ? runnerId : null,
    });
    return created.token;
  }

  /** Call a route from the list of routes. */
  async function call(route: string, token: string, id: string = randomUUID(), query = ''): Promise<Response> {
    const [method, path] = route.split(' ') as [string, string];
    return fetch(
      `${await app.getUrl()}${path.startsWith('/api/') ? '' : '/api/v1'}${path.replaceAll(/:\w+/g, id)}${query}`,
      {
        body: method === 'GET' ? undefined : '{}',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        method,
        redirect: 'manual',
      },
    );
  }

  it('opens only the declared routes, even for a token with every permission of an administrator', async () => {
    const token = await issue([...apiTokenPermissions]);
    expect(routes.length).toBeGreaterThan(80);
    expect(Object.keys(openRoutes).filter((route) => !routes.includes(route))).toEqual([]);

    const accepted: string[] = [];
    for (const route of routes) {
      if (publicRoutes.some((pattern) => pattern.test(route))) continue;
      const { status } = await call(route, token);
      if (status !== 401) accepted.push(route);
      // Unknown identifiers and empty bodies end behind the guard, never in a server error.
      if (openRoutes[route]) expect([route, [200, 204, 400, 404].includes(status)]).toEqual([route, true]);
    }
    expect(accepted.sort()).toEqual(Object.keys(openRoutes).sort());
  });

  it('refuses every open route without its permission', async () => {
    for (const [route, permissions] of Object.entries(openRoutes)) {
      const others = apiTokenPermissions.filter((permission) => !permissions.includes(permission));
      expect([route, (await call(route, await issue(others))).status]).toEqual([route, 403]);
    }
  });

  it('answers each read route with only the permission of the route', async () => {
    for (const [route, [permission]] of Object.entries(openRoutes)) {
      if (!route.startsWith('GET')) continue;
      const { status } = await call(route, await issue([permission!]));
      expect([route, status]).toEqual([route, route.includes(':id') ? 404 : 200]);
    }
  });

  it('returns only selected repositories and filters by documented fields only', async () => {
    const token = await issue(['repositories:read', 'work-items:read', 'packages:read'], [first]);
    const page = (await (await call('GET /repositories', token)).json()) as { items: Array<{ id: string }> };
    expect(page.items.map(({ id }) => id)).toEqual([first]);
    expect((await call('GET /repositories/:id', token, first)).status).toBe(200);
    expect((await call('GET /repositories/:id', token, second)).status).toBe(404);

    const filter = (where: object): string => `?where=${encodeURIComponent(JSON.stringify(where))}`;
    const filtered = await call('GET /repositories', token, '', filter({ name: 'second' }));
    expect(((await filtered.json()) as { items: object[] }).items).toEqual([]);
    expect((await call('GET /repositories', token, '', filter({ unsupported: 'a' }))).status).toBe(400);
  });

  it('offers no decisions for a work item, although the owner is an administrator', async () => {
    const item = await db.workItem.create({
      data: {
        kind: 'PULL_REQUEST',
        pullRequestId: (await db.pullRequest.findFirstOrThrow({ where: { repositoryId: first } })).id,
        repositoryId: first,
      },
    });
    const token = await issue(['work-items:read']);
    const detail = await call('GET /work-items/:id', token, item.id);
    expect(detail.status).toBe(200);
    expect(await detail.json()).toMatchObject({ decisions: [], id: item.id });
    expect((await call('POST /work-items/:id/decisions', token, item.id)).status).toBe(401);
  });

  it('limits a runner to the repositories of its API token', async () => {
    const token = await issue(['runner:packages'], [first]);
    const list = (await (await call('GET /runner/repositories', token)).json()) as Array<{ id: string }>;
    expect(list.map(({ id }) => id)).toEqual([first]);
    expect((await call('POST /runner/jobs/claim', token)).status).toBe(204);
    expect((await db.runner.findUniqueOrThrow({ where: { id: runnerId } })).lastSeenAt).not.toBeNull();
  });
});
