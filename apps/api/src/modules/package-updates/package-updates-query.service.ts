import { accessibleBy } from '@casl/prisma';
import { BadRequestException, Injectable } from '@nestjs/common';
import { type BaseDelegateTypeMap, type QueryOptionsMap, QueryService } from '@querry-kit/nest';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { createAccessibleWhere } from '../../casl/casl-prisma.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import {
  type GroupFields,
  repositoryField,
  repositoryProviderTypeField,
  scalarField,
  withoutFields,
} from '../../grouping/group-fields.js';
import { queryGroups } from '../../grouping/group-query.js';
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

/** Fields that callers may sort by. Others could reveal data of security alerts. */
export const packageUpdateFields = [
  'createdAt',
  'currentVersion',
  'manager',
  'manifest',
  'newVersion',
  'packageName',
  'repositoryId',
  'state',
  'updateType',
];

/** Fields that can group package updates. The service replaces the security field by the access of the caller. */
export const packageUpdateGroupFields: GroupFields = {
  fixesSecurityAlert: scalarField,
  manager: scalarField,
  packageName: scalarField,
  providerType: repositoryProviderTypeField,
  repositoryId: repositoryField,
  state: scalarField,
  updateType: scalarField,
};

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
      preserveJsonWhereTypes: true,
      subject: CaslSubject.PackageUpdate,
      accessibleWhere: createAccessibleWhere<AppAbility, CaslSubject.PackageUpdate, CaslAction>({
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
   * @throws BadRequestException - The query sorts by an unsupported field or has an invalid security filter.
   */
  toQueryOptions(query: PackageUpdateQueryDto, ability: AppAbility): QueryOptions {
    return {
      fields: query.fields,
      orderBy: query.orderBy && this.checkOrder(query.orderBy),
      page: query.page,
      perPage: query.perPage,
      where: this.toWhere(query.where, ability),
    } as QueryOptions;
  }

  /**
   * Count the available updates for every value of one grouping field.
   *
   * Updates in repositories whose alerts the caller may not read have no security value. Callers without access to any
   * alert cannot group by it.
   *
   * @param query - Grouping field, filters, order, and range.
   * @param ability - Caller ability that restricts the counted updates.
   * @returns One page of groups.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  queryGroups(query: GroupByQueryDto, ability: AppAbility): Promise<GroupByResultDto> {
    const fields: GroupFields = ability.can(CaslAction.Read, CaslSubject.SecurityAlert)
      ? {
          ...packageUpdateGroupFields,
          fixesSecurityAlert: {
            groups: [true, false, null].map((value) => ({
              value,
              where: this.securityValueWhere(value, ability) as Record<string, unknown>,
            })),
            kind: 'condition',
          },
        }
      : withoutFields(packageUpdateGroupFields, 'fixesSecurityAlert');
    const { search } = query;
    if (search) throw new BadRequestException('Package updates have no text search.');
    return queryGroups(this.prisma, {
      ability,
      fields,
      query,
      service: this,
      where: this.toWhere(query.where, ability),
    });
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
   * @param ability - Caller ability used to derive the database restriction.
   * @returns Prisma where input for visible security updates.
   */
  private securityWhere(ability: AppAbility): Prisma.PackageUpdateWhereInput {
    return this.securityValueWhere(true, ability);
  }

  /**
   * Select updates by the security value that the caller sees.
   *
   * Alert rules only use the repository identifier, so their restriction also applies to package updates.
   *
   * @param value - Visible security value, or null for updates in repositories whose alerts the caller may not read.
   * @param ability - Caller ability used to derive the database restriction.
   * @returns Prisma where input for these updates.
   */
  private securityValueWhere(value: boolean | null, ability: AppAbility): Prisma.PackageUpdateWhereInput {
    const alertAccess = ability.can(CaslAction.Read, CaslSubject.SecurityAlert)
      ? (accessibleBy(ability, CaslAction.Read).ofType(
          CaslSubject.SecurityAlert as never,
        ) as Prisma.PackageUpdateWhereInput)
      : { id: { in: [] } };
    // Unrestricted access is an empty condition, and Prisma ignores a negated empty condition.
    if (value === null) return { NOT: { AND: [alertAccess, { id: { notIn: [] } }] } };
    return { AND: [{ fixesSecurityAlert: value }, alertAccess] };
  }

  /**
   * Limit a caller filter to available updates and to security values that the caller may see.
   *
   * @param where - Filter whose fields the request pipe has checked.
   * @param ability - Caller ability used to derive the database restriction.
   * @returns A filter that cannot reveal hidden data.
   * @throws BadRequestException - The security filter is invalid.
   */
  private toWhere(where: unknown, ability: AppAbility): Prisma.PackageUpdateWhereInput {
    return { AND: [currentUpdates, this.restrictSecurityFilter(where ?? {}, ability)] };
  }

  /**
   * Replace security predicates at every level of a filter.
   *
   * @param where - Filter or part of it.
   * @param ability - Caller ability used to derive the database restriction.
   * @returns The filter with predicates limited to readable alerts.
   * @throws BadRequestException - The security filter is invalid.
   */
  private restrictSecurityFilter(where: unknown, ability: AppAbility): Prisma.PackageUpdateWhereInput {
    const conditions = Object.entries(where as object).map(([field, value]): Prisma.PackageUpdateWhereInput => {
      if (field === 'AND' || field === 'OR' || field === 'NOT') {
        const nested = (Array.isArray(value) ? value : [value]) as unknown[];
        return { [field]: nested.map((condition) => this.restrictSecurityFilter(condition, ability)) };
      }
      if (field !== 'fixesSecurityAlert') return { [field]: value as unknown };
      const expected: unknown =
        typeof value === 'object' && value !== null ? (value as { equals?: unknown }).equals : value;
      if (typeof expected !== 'boolean' && expected !== null) throw new BadRequestException('Invalid security filter.');
      return this.securityValueWhere(expected, ability);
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
      if (field !== 'id' && !packageUpdateFields.includes(field))
        throw new BadRequestException(`Sorting by ${field} is not supported.`);
    return [...orders, { id: 'asc' }];
  }
}
