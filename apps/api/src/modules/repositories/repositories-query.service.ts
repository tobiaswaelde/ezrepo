import { accessibleBy } from '@casl/prisma';
import { Injectable } from '@nestjs/common';
import { QueryService, type BaseDelegateTypeMap, type QueryOptionsMap } from '@querry-kit/nest';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { createAccessibleWhere } from '../../casl/casl-prisma.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ProviderType } from '../../generated/prisma/enums.js';
import type { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import { scalarField, type GroupFields } from '../../grouping/group-fields.js';
import { queryGroups } from '../../grouping/group-query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { RepositoryQueryDto } from './dto/repository-query.dto.js';

/** Prisma delegate type map used by Query Kit for tracked repositories. */
export interface RepositoryTypeMap extends BaseDelegateTypeMap {
  select: Prisma.RepositorySelect;
  include: Prisma.RepositoryInclude;
  whereInput: Prisma.RepositoryWhereInput;
  orderByWithRelationInput: Prisma.RepositoryOrderByWithRelationInput;
  whereUniqueInput: Prisma.RepositoryWhereUniqueInput;
  scalarFieldEnum: Prisma.RepositoryScalarFieldEnum;
  createInput: Prisma.RepositoryCreateInput;
  uncheckedCreateInput: Prisma.RepositoryUncheckedCreateInput;
  updateManyMutationInput: Prisma.RepositoryUpdateManyMutationInput;
  uncheckedUpdateManyInput: Prisma.RepositoryUncheckedUpdateManyInput;
  updateInput: Prisma.RepositoryUpdateInput;
  uncheckedUpdateInput: Prisma.RepositoryUncheckedUpdateInput;
  aggregateInputType: Prisma.RepositoryAggregateArgs;
}

/** Fields that can group tracked repositories. */
export const repositoryGroupFields: GroupFields = {
  enabled: scalarField,
  owner: scalarField,
  providerAccountId: { kind: 'foreignKey', label: 'providerAccount' },
  providerType: {
    kind: 'relationEnum',
    path: ['providerAccount', 'providerType'],
    values: Object.values(ProviderType),
  },
  updatesEnabled: scalarField,
};

/** Query Kit service that always combines repository filters with CASL access. */
@Injectable()
export class RepositoriesQueryService extends QueryService<
  typeof PrismaService.prototype.repository,
  RepositoryTypeMap,
  typeof PrismaService.prototype.repository,
  QueryOptionsMap<RepositoryTypeMap>,
  AppAbility,
  CaslSubject.Repository
> {
  /**
   * Initialize RepositoriesQueryService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param abilityFactory - Factory for role- and membership-aware CASL abilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilityFactory: CaslAbilityFactory,
  ) {
    super(prisma.repository, {
      preserveJsonWhereTypes: true,
      subject: CaslSubject.Repository,
      accessibleWhere: createAccessibleWhere<AppAbility, CaslSubject.Repository, CaslAction>({
        action: CaslAction.Read,
      }),
    });
  }

  /**
   * Resolve a repository read ability from the current user's persisted memberships.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns The CASL ability used for resource queries and DTO projection.
   */
  async getReadAbility(user: AuthenticatedUser): Promise<AppAbility> {
    const memberships =
      user.role === 'SYSTEM_ADMIN'
        ? []
        : await this.prisma.repositoryMembership.findMany({
            where: { userId: user.id },
            select: { repositoryId: true, role: true },
          });
    return this.abilityFactory.createForUser(user, memberships);
  }

  /**
   * Apply a stable default order when the table has no selected sort.
   *
   * @param query - Validated filters, sorting, pagination, or time-range options.
   * @returns Query Kit options with explicit relation loading and stable default sorting.
   */
  toQueryOptions(query: RepositoryQueryDto): QueryOptionsMap<RepositoryTypeMap>['query'] {
    const { search, where, ...options } = query;
    return {
      ...options,
      where: this.toWhere(where, search),
      orderBy: query.orderBy ?? [{ owner: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    };
  }

  /**
   * Count the visible repositories for every value of one grouping field.
   *
   * @param query - Grouping field, filters, order, and range.
   * @param ability - CASL ability that restricts the counted repositories.
   * @returns One page of groups.
   * @throws BadRequestException - The grouping field or the order is not supported.
   */
  queryGroups(query: GroupByQueryDto, ability: AppAbility): Promise<GroupByResultDto> {
    return queryGroups(this.prisma, {
      ability,
      fields: repositoryGroupFields,
      query,
      service: this,
      where: this.toWhere(query.where, query.search),
    });
  }

  /**
   * Combine the filters of a request with its text search.
   *
   * @param where - Checked filters of the request.
   * @param search - Text that the owner, name, or address must contain.
   * @returns The combined condition.
   */
  private toWhere(where: unknown, search: string | undefined): Prisma.RepositoryWhereInput {
    const condition = (where ?? {}) as Prisma.RepositoryWhereInput;
    if (!search) return condition;
    return {
      AND: [
        condition,
        {
          OR: [
            { owner: { contains: search, mode: 'insensitive' } },
            { name: { contains: search, mode: 'insensitive' } },
            { url: { contains: search, mode: 'insensitive' } },
          ],
        },
      ],
    };
  }

  /**
   * Return the Prisma restriction for repositories readable through the supplied ability.
   *
   * @param ability - CASL ability used to restrict resource access or exposed fields.
   * @returns A Prisma predicate limiting results to readable resources.
   */
  visibleWhere(ability: AppAbility): Prisma.RepositoryWhereInput {
    return accessibleBy(ability, CaslAction.Read).ofType(
      CaslSubject.Repository as never,
    ) as Prisma.RepositoryWhereInput;
  }
}
