import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TestDatabaseService } from '../../prisma/test-database.service.js';
import { ProviderRequestError } from '../providers/provider-request.error.js';
import { UpdateRequestFixture } from '../update-requests/update-request.fixture.js';
import { WorkItemCommentsService } from './work-item-comments.service.js';
import { WorkItemsQueryService } from './work-items-query.service.js';

describe('work item comments integration', () => {
  const prisma = new PrismaService();
  const database = new TestDatabaseService(prisma);
  const fixture = new UpdateRequestFixture(prisma);
  const abilities = new CaslAbilityFactory();
  const listComments = jest.fn();
  const adapters = { get: jest.fn() };
  const service = new WorkItemCommentsService(
    prisma,
    new WorkItemsQueryService(prisma, abilities),
    adapters as never,
    { decrypt: () => 'token' } as never,
  );
  const user = { authProvider: 'LOCAL' as const, id: 'viewer', role: 'VIEWER' as const, username: 'viewer' };
  let repositoryId: string;
  let id: string;

  beforeAll(async () => prisma.onModuleInit());
  beforeEach(async () => {
    listComments.mockReset();
    adapters.get.mockReturnValue({ listComments });
    await database.cleanup();
    repositoryId = (await fixture.createRepository('app')).id;
    const pullRequest = await prisma.pullRequest.findFirstOrThrow();
    id = (await prisma.workItem.create({ data: { kind: 'PULL_REQUEST', pullRequestId: pullRequest.id, repositoryId } }))
      .id;
  });
  afterAll(async () => {
    await database.cleanup();
    await prisma.$disconnect();
  });

  /** Read the comments as a viewer of the given repositories. */
  function read(...repositoryIds: string[]) {
    const memberships = repositoryIds.map((visibleId) => ({ repositoryId: visibleId, role: 'VIEWER' as const }));
    return service.read(id, abilities.createForUser(user, memberships));
  }

  it('returns the comments of a visible item without storing them', async () => {
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const url = 'https://github.test/pull/1#comment';
    const author = { avatarUrl: null, displayName: null, url: null, username: 'octo' };
    listComments.mockResolvedValue({
      comments: [
        { author: { ...author, providerActorId: '5' }, body: 'Looks good', createdAt, providerCommentId: '9', url },
      ],
      truncated: false,
    });
    expect(await read(repositoryId)).toEqual({
      comments: [{ author, body: 'Looks good', createdAt, id: '9', url }],
      state: 'AVAILABLE',
      truncated: false,
    });
    expect(listComments).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: 'token' }),
      expect.objectContaining({ name: 'app' }),
      '1',
    );
    expect(await prisma.providerActor.count()).toBe(0);
  });

  it('does not ask the provider about hidden items', async () => {
    await expect(read()).rejects.toMatchObject({ status: 404 });
    expect(listComments).not.toHaveBeenCalled();
  });

  it.each([
    ['RATE_LIMITED', new ProviderRequestError('GitHub', 403, null, true)],
    ['UNAVAILABLE', new ProviderRequestError('GitHub', 500, null)],
    ['UNAVAILABLE', new TypeError('fetch failed')],
  ])('reports %s instead of failing', async (state, error) => {
    listComments.mockRejectedValue(error);
    expect(await read(repositoryId)).toEqual({ comments: [], state, truncated: false });
  });

  it('reports providers without comments and disabled accounts', async () => {
    await prisma.providerAccount.updateMany({ data: { enabled: false } });
    expect(await read(repositoryId)).toMatchObject({ state: 'UNAVAILABLE' });
    adapters.get.mockReturnValue({});
    expect(await read(repositoryId)).toMatchObject({ state: 'UNSUPPORTED' });
  });
});
