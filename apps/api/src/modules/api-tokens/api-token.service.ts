import { createHash, randomBytes } from 'node:crypto';

import { subject } from '@casl/ability';
import { accessibleBy } from '@casl/prisma';
import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { apiTokenPermissions, type ApiTokenPermission } from './api-token-permissions.js';
import type { ApiTokenDto, CreateApiTokenDto, CreatedApiTokenDto } from './api-token.dto.js';

/** Marks bearer values that this service issues. */
export const apiTokenPrefix = 'ezrepo_api_';

const metadata = {
  id: true,
  userId: true,
  name: true,
  tokenPrefix: true,
  permissions: true,
  allRepositories: true,
  runnerId: true,
  createdAt: true,
  expiresAt: true,
  revokedAt: true,
  lastUsedAt: true,
  repositories: { select: { repositoryId: true } },
  runner: { select: { name: true } },
  user: { select: { username: true } },
} satisfies Prisma.ApiTokenSelect;

/** Reduced request context. The owner is only named; neither the role nor an unrestricted ability is exposed. */
export interface ApiTokenAccess {
  ability: AppAbility;
  alertRepositoryIds: string[];
  owner: Pick<AuthenticatedUser, 'authProvider' | 'id' | 'username'>;
  permissions: ApiTokenPermission[];
  repositoryIds: string[];
  runnerId: string | null;
}

/**
 * Project stored grants without returning unsupported permissions.
 *
 * @param record - Safe token projection.
 * @returns Public token metadata.
 */
function describeToken(record: Prisma.ApiTokenGetPayload<{ select: typeof metadata }>): ApiTokenDto {
  const { repositories, permissions, runner, user, ...fields } = record;
  return {
    ...fields,
    permissions: apiTokenPermissions.filter((permission) => permissions.includes(permission)),
    repositoryIds: repositories.map(({ repositoryId }) => repositoryId),
    runnerName: runner?.name ?? null,
    username: user.username,
  };
}

/** Issues user-owned tokens and resolves their current access on every use. */
@Injectable()
export class ApiTokenService {
  /**
   * Initialize the token service.
   *
   * @param prisma - Database client for token grants and current memberships.
   * @param abilities - Factory for owner and restricted token abilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilities: CaslAbilityFactory,
  ) {}

  /**
   * List tokens visible to the caller.
   *
   * @param user - Signed-in owner or administrator.
   * @returns Safe metadata in reverse creation order.
   */
  async list(user: AuthenticatedUser): Promise<ApiTokenDto[]> {
    const records = await this.prisma.apiToken.findMany({
      where: user.role === 'SYSTEM_ADMIN' ? {} : { userId: user.id },
      select: metadata,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    return records.map(describeToken);
  }

  /**
   * Revoke a visible token without revealing whether another user's token exists.
   *
   * @param user - Signed-in owner or administrator.
   * @param id - Token identifier.
   * @returns A promise that resolves after revocation.
   */
  async revoke(user: AuthenticatedUser, id: string): Promise<void> {
    await this.prisma.apiToken.updateMany({
      where: { id, revokedAt: null, ...(user.role === 'SYSTEM_ADMIN' ? {} : { userId: user.id }) },
      data: { revokedAt: new Date() },
    });
  }

  /**
   * Create a token with explicit scope and a single disclosure of the secret.
   *
   * @param user - Signed-in owner.
   * @param input - Validated token settings.
   * @returns Token secret and safe metadata.
   * @throws BadRequestException - Invalid expiry, scope, or runner selection.
   * @throws ForbiddenException - The grant exceeds the owner's rights.
   */
  async create(user: AuthenticatedUser, input: CreateApiTokenDto): Promise<CreatedApiTokenDto> {
    const expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
    if (expiresAt && !(expiresAt.getTime() > Date.now())) throw new BadRequestException('Expected a future expiry.');
    const { permissions, allRepositories, repositoryIds, runnerId } = input;
    if (allRepositories !== (repositoryIds.length === 0)) throw new BadRequestException('Invalid repository scope.');
    if (permissions.some((permission) => permission.startsWith('runner:')) !== Boolean(runnerId))
      throw new BadRequestException('Invalid runner selection.');
    if (
      runnerId &&
      (user.role !== 'SYSTEM_ADMIN' || !(await this.prisma.runner.count({ where: { id: runnerId, revokedAt: null } })))
    )
      throw new ForbiddenException();
    const scope = await this.scope(user, allRepositories, repositoryIds, runnerId ?? null);
    if (!allRepositories && scope.repositoryIds.length !== repositoryIds.length) throw new ForbiddenException();
    if (
      permissions.includes('security-alerts:read') &&
      user.role !== 'SYSTEM_ADMIN' &&
      !scope.alertRepositoryIds.length
    )
      throw new ForbiddenException();
    const token = `${apiTokenPrefix}${randomBytes(32).toString('base64url')}`;
    const record = await this.prisma.apiToken.create({
      select: metadata,
      data: {
        userId: user.id,
        name: input.name.trim(),
        expiresAt,
        allRepositories,
        permissions,
        runnerId,
        tokenHash: createHash('sha256').update(token).digest('hex'),
        tokenPrefix: token.slice(0, 20),
        repositories: { create: repositoryIds.map((repositoryId) => ({ repositoryId })) },
      },
    });
    return { ...describeToken(record), token };
  }

  /**
   * Resolve a bearer value against live grants, role, memberships, and runner assignments.
   *
   * @param token - Unlogged bearer secret.
   * @returns Restricted access for one request.
   * @throws UnauthorizedException - Invalid, expired, revoked, or orphaned token or runner.
   */
  async authenticate(token: string): Promise<ApiTokenAccess> {
    if (!/^ezrepo_api_[A-Za-z0-9_-]{43}$/.test(token)) throw new UnauthorizedException();
    const record = await this.prisma.apiToken.findUnique({
      where: { tokenHash: createHash('sha256').update(token).digest('hex') },
      select: {
        ...metadata,
        user: { select: { id: true, username: true, role: true, authProvider: true } },
        runner: { select: { name: true, revokedAt: true } },
      },
    });
    if (!record || record.revokedAt || (record.expiresAt && record.expiresAt <= new Date()))
      throw new UnauthorizedException();
    const { permissions, repositoryIds: selected, allRepositories, runnerId } = describeToken(record);
    if (
      permissions.some((permission) => permission.startsWith('runner:')) &&
      (record.user.role !== 'SYSTEM_ADMIN' || !record.runner || record.runner.revokedAt)
    )
      throw new UnauthorizedException();
    const { repositoryIds, alertRepositoryIds } = await this.scope(record.user, allRepositories, selected, runnerId);
    const now = new Date();
    const used = await this.prisma.apiToken.updateMany({
      where: { id: record.id, revokedAt: null, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      data: { lastUsedAt: now },
    });
    if (!used.count) throw new UnauthorizedException();
    return {
      ability: this.abilities.createForApiToken(permissions, repositoryIds, alertRepositoryIds),
      alertRepositoryIds,
      owner: { authProvider: record.user.authProvider, id: record.user.id, username: record.user.username },
      permissions,
      repositoryIds,
      runnerId,
    };
  }

  /**
   * Intersect repository grants in the database, including an empty selection after deletion.
   *
   * @param user - Current owner.
   * @param all - Whether new visible repositories should be included.
   * @param selected - Explicit repository identifiers.
   * @param runnerId - Optional runner restricting the grant.
   * @returns Visible repositories and their alert-readable subset.
   */
  private async scope(
    user: AuthenticatedUser,
    all: boolean,
    selected: string[],
    runnerId: string | null,
  ): Promise<{ repositoryIds: string[]; alertRepositoryIds: string[] }> {
    const memberships = await this.prisma.repositoryMembership.findMany({
      select: { repositoryId: true, role: true },
      where: { userId: user.id },
    });
    const owner = this.abilities.createForUser(user, memberships);
    const visible = accessibleBy(owner, CaslAction.Read).ofType(
      CaslSubject.Repository as never,
    ) as Prisma.RepositoryWhereInput;
    const repositories = await this.prisma.repository.findMany({
      select: { id: true },
      where: {
        AND: [visible, all ? {} : { id: { in: selected } }, runnerId ? { runnerAssignment: { runnerId } } : {}],
      },
    });
    const repositoryIds = repositories.map(({ id }) => id);
    const alertRepositoryIds = repositoryIds.filter((repositoryId) =>
      owner.can(CaslAction.Read, subject(CaslSubject.SecurityAlert, { repositoryId })),
    );
    return { repositoryIds, alertRepositoryIds };
  }
}
