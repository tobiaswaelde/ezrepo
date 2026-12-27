import { accessibleBy } from '@casl/prisma';
import { BadRequestException, Injectable } from '@nestjs/common';
import {
  type BaseDelegateTypeMap,
  createCaslAccessibleWhere,
  type QueryOptionsMap,
  QueryService,
} from '@querry-kit/nest';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { PackageUpdateQueryDto } from './dto/package-update-query.dto.js';
import { isInventoryOutdated, type PackageUpdateOverviewDto } from './dto/package-update.dto.js';

export interface PackageUpdateTypeMap extends BaseDelegateTypeMap {
  select: Prisma.PackageUpdateSelect;
  include: Prisma.PackageUpdateInclude;
  whereInput: Prisma.PackageUpdateWhereInput;
  orderByWithRelationInput: Prisma.PackageUpdateOrderByWithRelationInput;
  whereUniqueInput: Prisma.PackageUpdateWhereUniqueInput;
  scalarFieldEnum: Prisma.PackageUpdateScalarFieldEnum;
  createInput: Prisma.PackageUpdateCreateInput;
  uncheckedCreateInput: Prisma.PackageUpdateUncheckedCreateInput;
  updateManyMutationInput: Prisma.PackageUpdateUpdateManyMutationInput;
  uncheckedUpdateManyInput: Prisma.PackageUpdateUncheckedUpdateManyInput;
  updateInput: Prisma.PackageUpdateUpdateInput;
  uncheckedUpdateInput: Prisma.PackageUpdateUncheckedUpdateInput;
  aggregateInputType: Prisma.PackageUpdateAggregateArgs;
}

type QueryOptions = QueryOptionsMap<PackageUpdateTypeMap>['query'];

/** Fields that callers may filter and sort by. Others could reveal data of security alerts. */
const publicFields = new Set([
  'createdAt',
  'currentVersion',
  'manager',
  'manifest',
  'newVersion',
  'packageName',
  'repositoryId',
  'updateType',
]);
const currentUpdates = { repository: { enabled: true }, state: 'AVAILABLE' } satisfies Prisma.PackageUpdateWhereInput;
const defaultOrder: Prisma.PackageUpdateOrderByWithRelationInput[] = [
  { packageName: 'asc' },
  { repositoryId: 'asc' },
  { manifest: 'asc' },
  { id: 'asc' },
];

/** Permission-aware package-update queries that keep security information limited to alert readers. */
@Injectable()
export class PackageUpdatesQueryService extends QueryService<
  typeof PrismaService.prototype.packageUpdate,
  PackageUpdateTypeMap,
  typeof PrismaService.prototype.packageUpdate,
  QueryOptionsMap<PackageUpdateTypeMap>,
  AppAbility,
  CaslSubject.PackageUpdate
> {
  /**
   * Initialize PackageUpdatesQueryService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param abilityFactory - Factory for role- and membership-aware CASL abilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilityFactory: CaslAbilityFactory,
  ) {
    super(prisma.packageUpdate, {
      subject: CaslSubject.PackageUpdate,
      accessibleWhere: createCaslAccessibleWhere<AppAbility, CaslSubject.PackageUpdate, CaslAction>({
        action: CaslAction.Read,
      }),
    });
  }

  /**
   * Resolve a read ability from the caller's persisted repository memberships.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns The CASL ability used for queries and DTO projection.
   */
  async getReadAbility(user: AuthenticatedUser): Promise<AppAbility> {
    const memberships =
      user.role === 'SYSTEM_ADMIN'
        ? []
        : await this.prisma.repositoryMembership.findMany({
            select: { repositoryId: true, role: true },
            where: { userId: user.id },
          });
    return this.abilityFactory.createForUser(user, memberships);
  }

  /**
   * Convert caller filters into safe query options for currently available updates.
   *
   * @param query - Validated pagination, filters, sorting, and field selection.
   * @param ability - Caller ability that limits the security filter.
   * @returns Query Kit options without unsupported or revealing predicates.
   * @throws BadRequestException - The query filters or sorts by an unsupported field.
   */
  toQueryOptions(query: PackageUpdateQueryDto, ability: AppAbility): QueryOptions {
    return {
      fields: query.fields,
      orderBy: query.orderBy && this.checkOrder(query.orderBy),
      page: query.page,
      perPage: query.perPage,
      where: { AND: [currentUpdates, this.restrictWhere(query.where ?? {}, this.securityWhere(ability))] },
    } as QueryOptions;
  }

  /**
   * Run a paginated query that lists security updates first unless the caller selected another order.
   *
   * Only updates whose alerts the caller may read move to the front. Otherwise, the order itself would reveal them.
   *
   * @typeParam T - Model returned for each item.
   * @param options - Query options created by `toQueryOptions`.
   * @param ability - Caller ability that restricts the result.
   * @returns The requested page and its metadata.
   */
  override async query<T = unknown>(options: QueryOptions, ability?: AppAbility) {
    if (options.orderBy || !ability) return super.query<T>(options, ability);

    const page = options.page ?? 1;
    const perPage = options.perPage ?? 10;
    const skip = (page - 1) * perPage;
    const where = (options.where ?? {}) as Prisma.PackageUpdateWhereInput;
    const security = this.securityWhere(ability);
    const base = { include: options.include, orderBy: defaultOrder };
    const [itemCount, securityCount] = await Promise.all([
      this.count({ where }, ability),
      this.count({ where: { AND: [where, security] } }, ability),
    ]);
    const securityItems =
      skip < securityCount
        ? await this.findMany<T>({ ...base, skip, take: perPage, where: { AND: [where, security] } }, ability)
        : [];
    const otherItems =
      securityItems.length < perPage
        ? await this.findMany<T>(
            {
              ...base,
              skip: Math.max(0, skip - securityCount),
              take: perPage - securityItems.length,
              where: { AND: [where, { NOT: security }] },
            },
            ability,
          )
        : [];
    return {
      items: [...securityItems, ...otherItems],
      pageMeta: this.createPageMeta({ itemCount, pageOptions: { page, perPage } }),
    };
  }

  /**
   * Summarize visible updates and the age of their inventories.
   *
   * @param ability - Caller ability that restricts the result.
   * @returns Counters, package managers, and inventory ages.
   */
  async overview(ability: AppAbility): Promise<PackageUpdateOverviewDto> {
    const visible = { AND: [this.visibleWhere(ability), currentUpdates] };
    const canReadAlerts = ability.can(CaslAction.Read, CaslSubject.SecurityAlert);
    const [available, major, security, managers, inventories] = await Promise.all([
      this.prisma.packageUpdate.count({ where: visible }),
      this.prisma.packageUpdate.count({ where: { AND: [visible, { updateType: 'MAJOR' }] } }),
      canReadAlerts
        ? this.prisma.packageUpdate.count({ where: { AND: [visible, this.securityWhere(ability)] } })
        : null,
      this.prisma.packageUpdate.findMany({
        distinct: ['manager'],
        orderBy: { manager: 'asc' },
        select: { manager: true },
        where: visible,
      }),
      this.prisma.packageInventory.findMany({
        orderBy: [{ repository: { owner: 'asc' } }, { repository: { name: 'asc' } }],
        select: { capturedAt: true, repository: { select: { id: true, name: true, owner: true } } },
        where: {
          repository: {
            AND: [
              accessibleBy(ability, CaslAction.Read).ofType(
                CaslSubject.Repository as never,
              ) as Prisma.RepositoryWhereInput,
              { enabled: true },
            ],
          },
        },
      }),
    ]);
    return {
      available,
      inventories: inventories.map(({ capturedAt, repository }) => ({
        capturedAt,
        outdated: isInventoryOutdated(capturedAt),
        repositoryId: repository.id,
        repositoryName: repository.name,
        repositoryOwner: repository.owner,
      })),
      major,
      managers: managers.map(({ manager }) => manager),
      security,
    };
  }

  /**
   * Return the Prisma restriction for updates readable through the supplied ability.
   *
   * @param ability - Caller ability used to derive the database restriction.
   * @returns Prisma where input that enforces repository access.
   */
  private visibleWhere(ability: AppAbility): Prisma.PackageUpdateWhereInput {
    return accessibleBy(ability, CaslAction.Read).ofType(
      CaslSubject.PackageUpdate as never,
    ) as Prisma.PackageUpdateWhereInput;
  }

  /**
   * Select security updates in repositories whose alerts the caller may read.
   *
   * Alert rules only use the repository identifier, so their restriction also applies to package updates.
   *
   * @param ability - Caller ability used to derive the database restriction.
   * @returns Prisma where input for visible security updates.
   */
  private securityWhere(ability: AppAbility): Prisma.PackageUpdateWhereInput {
    const alertAccess = ability.can(CaslAction.Read, CaslSubject.SecurityAlert)
      ? (accessibleBy(ability, CaslAction.Read).ofType(
          CaslSubject.SecurityAlert as never,
        ) as Prisma.PackageUpdateWhereInput)
      : { id: { in: [] } };
    return { AND: [{ fixesSecurityAlert: true }, alertAccess] };
  }

  /**
   * Rebuild a caller filter from supported fields and limit its security predicate to readable alerts.
   *
   * @param where - Untrusted filter object.
   * @param security - Restriction that selects visible security updates.
   * @returns A filter that cannot reveal hidden data.
   * @throws BadRequestException - The filter uses an unsupported field.
   */
  private restrictWhere(where: unknown, security: Prisma.PackageUpdateWhereInput): Prisma.PackageUpdateWhereInput {
    if (typeof where !== 'object' || where === null || Array.isArray(where))
      throw new BadRequestException('Invalid package-update filter.');
    const conditions = Object.entries(where).map(([field, value]): Prisma.PackageUpdateWhereInput => {
      if (field === 'AND' || field === 'OR' || field === 'NOT') {
        const nested = Array.isArray(value) ? value : [value];
        return { [field]: nested.map((condition) => this.restrictWhere(condition, security)) };
      }
      if (field === 'fixesSecurityAlert') {
        const expected: unknown = typeof value === 'object' && value !== null ? value.equals : value;
        if (typeof expected !== 'boolean') throw new BadRequestException('Invalid security filter.');
        return expected ? security : { NOT: security };
      }
      if (!publicFields.has(field)) throw new BadRequestException(`Filtering by ${field} is not supported.`);
      return { [field]: value as unknown };
    });
    return { AND: conditions };
  }

  /**
   * Accept only sorting by public fields and add a stable final order.
   *
   * @param orderBy - Untrusted sort object or list.
   * @returns The checked sort list.
   * @throws BadRequestException - The query sorts by an unsupported field.
   */
  private checkOrder(orderBy: unknown): Prisma.PackageUpdateOrderByWithRelationInput[] {
    const orders = (Array.isArray(orderBy) ? orderBy : [orderBy]) as Prisma.PackageUpdateOrderByWithRelationInput[];
    for (const field of orders.flatMap((order) => Object.keys(order)))
      if (field !== 'id' && !publicFields.has(field))
        throw new BadRequestException(`Sorting by ${field} is not supported.`);
    return [...orders, { id: 'asc' }];
  }
}
