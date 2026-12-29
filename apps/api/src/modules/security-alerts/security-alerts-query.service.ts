import { accessibleBy } from '@casl/prisma';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { QueryService, type BaseDelegateTypeMap, type QueryOptionsMap } from '@querry-kit/nest';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { createAccessibleWhere } from '../../casl/casl-prisma.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import {
  nullableField,
  repositoryField,
  repositoryProviderTypeField,
  scalarField,
  type GroupFields,
} from '../../grouping/group-fields.js';
import { queryGroups } from '../../grouping/group-query.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { SecurityAlertQueryDto } from './dto/security-alert-query.dto.js';

export interface SecurityAlertTypeMap extends BaseDelegateTypeMap {
  select: Prisma.SecurityAlertSelect;
  include: Prisma.SecurityAlertInclude;
  whereInput: Prisma.SecurityAlertWhereInput;
  orderByWithRelationInput: Prisma.SecurityAlertOrderByWithRelationInput;
  whereUniqueInput: Prisma.SecurityAlertWhereUniqueInput;
  scalarFieldEnum: Prisma.SecurityAlertScalarFieldEnum;
  createInput: Prisma.SecurityAlertCreateInput;
  uncheckedCreateInput: Prisma.SecurityAlertUncheckedCreateInput;
  updateManyMutationInput: Prisma.SecurityAlertUpdateManyMutationInput;
  uncheckedUpdateManyInput: Prisma.SecurityAlertUncheckedUpdateManyInput;
  updateInput: Prisma.SecurityAlertUpdateInput;
  uncheckedUpdateInput: Prisma.SecurityAlertUncheckedUpdateInput;
  aggregateInputType: Prisma.SecurityAlertAggregateArgs;
}

/** Fields that can group security alerts. The kind of alert decides which of them have values. */
export const securityAlertGroupFields: GroupFields = {
  ecosystem: nullableField,
  packageName: nullableField,
  providerType: repositoryProviderTypeField,
  repositoryId: repositoryField,
  ruleId: nullableField,
  secretType: nullableField,
  severity: scalarField,
  state: scalarField,
  tool: nullableField,
};

/** Query Kit security-alert service with manager-only repository restrictions. */
@Injectable()
export class SecurityAlertsQueryService extends QueryService<
  typeof PrismaService.prototype.securityAlert,
  SecurityAlertTypeMap,
  typeof PrismaService.prototype.securityAlert,
  QueryOptionsMap<SecurityAlertTypeMap>,
  AppAbility,
  CaslSubject.SecurityAlert
> {
  /**
   * Initialize the permission-aware security-alert query service.
   *
   * @param prisma - Database client used by Query Kit.
   * @param abilityFactory - Factory for repository-scoped CASL abilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilityFactory: CaslAbilityFactory,
  ) {
    super(prisma.securityAlert, {
      preserveJsonWhereTypes: true,
      subject: CaslSubject.SecurityAlert,
      accessibleWhere: createAccessibleWhere<AppAbility, CaslSubject.SecurityAlert, CaslAction>({
        action: CaslAction.Read,
      }),
    });
  }

  /**
   * Resolve a read ability from manager memberships or system administration.
   *
   * @param user - Authenticated caller.
   * @returns Ability restricted to managed repositories when required.
   * @throws ForbiddenException - When the caller is not a manager or system administrator.
   */
  async getReadAbility(user: AuthenticatedUser): Promise<AppAbility> {
    if (user.apiToken) return user.apiToken.ability;
    if (user.role === 'VIEWER') throw new ForbiddenException('Manager access is required.');
    const memberships =
      user.role === 'SYSTEM_ADMIN'
        ? []
        : await this.prisma.repositoryMembership.findMany({
            select: { repositoryId: true, role: true },
            where: { role: 'MANAGER', userId: user.id },
          });
    return this.abilityFactory.createForUser(user, memberships);
  }

  /**
   * Return managed repository IDs, or undefined for unrestricted system administrators.
   *
   * @param user - Authenticated caller.
   * @returns Managed repository IDs, or undefined for a system administrator.
   * @throws ForbiddenException - When the caller is not a manager or system administrator.
   */
  async visibleRepositoryIds(user: AuthenticatedUser): Promise<string[] | undefined> {
    if (user.apiToken) return user.apiToken.alertRepositoryIds;
    if (user.role === 'SYSTEM_ADMIN') return undefined;
    if (user.role !== 'MANAGER') throw new ForbiddenException('Manager access is required.');
    const memberships = await this.prisma.repositoryMembership.findMany({
      select: { repositoryId: true },
      where: { role: 'MANAGER', userId: user.id },
    });
    return memberships.map(({ repositoryId }) => repositoryId);
  }

  /**
   * Convert validated search and Query Kit fields into stable query options.
   *
   * @param query - Validated security-alert list query.
   * @returns Query Kit options with stable ordering and optional search.
   */
  toQueryOptions(query: SecurityAlertQueryDto): QueryOptionsMap<SecurityAlertTypeMap>['query'] {
    const { search, where, ...options } = query;
    return {
      ...options,
      orderBy: query.orderBy ?? [{ providerUpdatedAt: 'desc' }, { id: 'desc' }],
      where: this.toWhere(where, search),
    };
  }

  /**
   * Count the visible security alerts for every value of one grouping field.
   *
   * @param query - Grouping field, filters, order, and range.
   * @param ability - CASL ability that restricts the counted entries.
   * @returns One page of groups.
   * @throws BadRequestException - The grouping field or the order is not supported.
   */
  queryGroups(query: GroupByQueryDto, ability: AppAbility): Promise<GroupByResultDto> {
    return queryGroups(this.prisma, {
      ability,
      fields: securityAlertGroupFields,
      query,
      service: this,
      where: this.toWhere(query.where, query.search),
    });
  }

  /**
   * Combine the filters of a request with its text search.
   *
   * @param where - Checked filters of the request.
   * @param search - Case-insensitive search text.
   * @returns The combined condition, or nothing without filters and search.
   */
  private toWhere(where: unknown, search: string | undefined): Prisma.SecurityAlertWhereInput | undefined {
    const condition = where as Prisma.SecurityAlertWhereInput | undefined;
    if (!search) return condition;
    return {
      AND: [
        condition ?? {},
        {
          OR: [
            { title: { contains: search, mode: 'insensitive' } },
            { packageName: { contains: search, mode: 'insensitive' } },
            { ruleId: { contains: search, mode: 'insensitive' } },
            { secretType: { contains: search, mode: 'insensitive' } },
          ],
        },
      ],
    };
  }

  /**
   * Return the Prisma restriction for alerts readable through the supplied ability.
   *
   * @param ability - Caller ability used to derive the database restriction.
   * @returns Prisma where input that enforces repository access.
   */
  visibleWhere(ability: AppAbility): Prisma.SecurityAlertWhereInput {
    return accessibleBy(ability, CaslAction.Read).ofType(
      CaslSubject.SecurityAlert as never,
    ) as Prisma.SecurityAlertWhereInput;
  }
}
