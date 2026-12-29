import { accessibleBy } from '@casl/prisma';
import { Injectable } from '@nestjs/common';
import { QueryService, type BaseDelegateTypeMap, type QueryOptionsMap } from '@querry-kit/nest';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { createAccessibleWhere } from '../../casl/casl-prisma.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { GroupByResultDto } from '../../grouping/group-by.dto.js';
import {
  nullableField,
  repositoryField,
  repositoryProviderTypeField,
  scalarField,
  workItemStateField,
  type GroupFields,
} from '../../grouping/group-fields.js';
import { queryGroups } from '../../grouping/group-query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { WorkItemGroupByQueryDto } from '../work-items/group-by-query.dto.js';
import type { IssueQueryDto } from './dto/issue-query.dto.js';

export interface IssueTypeMap extends BaseDelegateTypeMap {
  select: Prisma.IssueSelect;
  include: Prisma.IssueInclude;
  whereInput: Prisma.IssueWhereInput;
  orderByWithRelationInput: Prisma.IssueOrderByWithRelationInput;
  whereUniqueInput: Prisma.IssueWhereUniqueInput;
  scalarFieldEnum: Prisma.IssueScalarFieldEnum;
  createInput: Prisma.IssueCreateInput;
  uncheckedCreateInput: Prisma.IssueUncheckedCreateInput;
  updateManyMutationInput: Prisma.IssueUpdateManyMutationInput;
  uncheckedUpdateManyInput: Prisma.IssueUncheckedUpdateManyInput;
  updateInput: Prisma.IssueUpdateInput;
  uncheckedUpdateInput: Prisma.IssueUncheckedUpdateInput;
  aggregateInputType: Prisma.IssueAggregateArgs;
}

/** Fields that can group issues. */
export const issueGroupFields: GroupFields = {
  authorId: { kind: 'foreignKey', label: 'providerActor' },
  milestone: nullableField,
  providerType: repositoryProviderTypeField,
  repositoryId: repositoryField,
  state: scalarField,
  workItemState: workItemStateField,
};

/** Query Kit issue service that always applies repository-scoped CASL access. */
@Injectable()
export class IssuesQueryService extends QueryService<
  typeof PrismaService.prototype.issue,
  IssueTypeMap,
  typeof PrismaService.prototype.issue,
  QueryOptionsMap<IssueTypeMap>,
  AppAbility,
  CaslSubject.Issue
> {
  /**
   * Initialize IssuesQueryService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param abilityFactory - Factory for role- and membership-aware CASL abilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilityFactory: CaslAbilityFactory,
  ) {
    super(prisma.issue, {
      preserveJsonWhereTypes: true,
      subject: CaslSubject.Issue,
      accessibleWhere: createAccessibleWhere<AppAbility, CaslSubject.Issue, CaslAction>({
        action: CaslAction.Read,
      }),
    });
  }

  /**
   * Resolve the resource read ability for the authenticated user.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns The CASL ability used for resource queries and DTO projection.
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
   * Convert resource filters and sorting into Query Kit options with stable default ordering.
   *
   * @param query - Validated filters, sorting, pagination, or time-range options.
   * @returns Query Kit options with explicit relation loading and stable default sorting.
   */
  toQueryOptions(query: IssueQueryDto): QueryOptionsMap<IssueTypeMap>['query'] {
    const { labels, search, where, ...options } = query;
    return {
      ...options,
      orderBy: query.orderBy ?? [{ providerUpdatedAt: 'desc' }, { id: 'desc' }],
      where: this.toWhere({ labels, search, where }),
    };
  }

  /**
   * Count the visible issues for every value of one grouping field.
   *
   * @param query - Grouping field, filters, order, and range.
   * @param ability - CASL ability that restricts the counted entries.
   * @returns One page of groups.
   * @throws BadRequestException - The grouping field or the order is not supported.
   */
  queryGroups(query: WorkItemGroupByQueryDto, ability: AppAbility): Promise<GroupByResultDto> {
    return queryGroups(this.prisma, {
      ability,
      fields: issueGroupFields,
      query,
      service: this,
      where: this.toWhere(query),
    });
  }

  /**
   * Combine the filters of a request with its labels and text search.
   *
   * @param query - Checked filters, labels, and search text.
   * @returns The combined condition.
   */
  private toWhere(query: Pick<WorkItemGroupByQueryDto, 'labels' | 'search' | 'where'>): Prisma.IssueWhereInput {
    const { labels, search, where } = query;
    const constraints: Prisma.IssueWhereInput[] = [where ?? {}];
    if (search)
      constraints.push({
        OR: [{ number: { contains: search } }, { title: { contains: search, mode: 'insensitive' } }],
      });
    for (const label of labels ?? [])
      constraints.push({ labels: { some: { label: { normalizedName: label.trim().toLocaleLowerCase('en-US') } } } });
    return { AND: constraints };
  }

  /**
   * Build the database restriction for resources readable through the supplied ability.
   *
   * @param ability - CASL ability used to restrict resource access or exposed fields.
   * @returns A Prisma predicate limiting results to readable resources.
   */
  visibleWhere(ability: AppAbility): Prisma.IssueWhereInput {
    return accessibleBy(ability, CaslAction.Read).ofType(CaslSubject.Issue as never) as Prisma.IssueWhereInput;
  }
}
