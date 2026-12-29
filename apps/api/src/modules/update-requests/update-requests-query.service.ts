import { subject } from '@casl/ability';
import { accessibleBy } from '@casl/prisma';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { type BaseDelegateTypeMap, type QueryOptionsMap, QueryService } from '@querry-kit/nest';

import { CaslAbilityFactory } from '../../casl/casl-ability.factory.js';
import { CaslAction } from '../../casl/casl-action.js';
import { createAccessibleWhere } from '../../casl/casl-prisma.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { AppAbility } from '../../casl/types.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedUser } from '../auth/types.js';
import type { UpdateRequestQueryDto } from './dto/update-request-query.dto.js';
import { UpdateRequestDetailDto, updateRequestDetailInclude } from './dto/update-request.dto.js';
import { findAiRepairBlocker } from './update-eligibility.service.js';

export interface UpdateRequestTypeMap extends BaseDelegateTypeMap {
  select: Prisma.UpdateRequestSelect;
  include: Prisma.UpdateRequestInclude;
  whereInput: Prisma.UpdateRequestWhereInput;
  orderByWithRelationInput: Prisma.UpdateRequestOrderByWithRelationInput;
  whereUniqueInput: Prisma.UpdateRequestWhereUniqueInput;
  scalarFieldEnum: Prisma.UpdateRequestScalarFieldEnum;
  createInput: Prisma.UpdateRequestCreateInput;
  uncheckedCreateInput: Prisma.UpdateRequestUncheckedCreateInput;
  updateManyMutationInput: Prisma.UpdateRequestUpdateManyMutationInput;
  uncheckedUpdateManyInput: Prisma.UpdateRequestUncheckedUpdateManyInput;
  updateInput: Prisma.UpdateRequestUpdateInput;
  uncheckedUpdateInput: Prisma.UpdateRequestUncheckedUpdateInput;
  aggregateInputType: Prisma.UpdateRequestAggregateArgs;
}

type QueryOptions = QueryOptionsMap<UpdateRequestTypeMap>['query'];

/** Fields that callers may filter and sort by. Relations could reveal data of users. */
const publicFields = new Set(['createdAt', 'finishedAt', 'repositoryId', 'state', 'stateChangedAt', 'updateType']);

/** Permission-aware queries of update requests and their history. */
@Injectable()
export class UpdateRequestsQueryService extends QueryService<
  typeof PrismaService.prototype.updateRequest,
  UpdateRequestTypeMap,
  typeof PrismaService.prototype.updateRequest,
  QueryOptionsMap<UpdateRequestTypeMap>,
  AppAbility,
  CaslSubject.UpdateRequest
> {
  /**
   * Initialize UpdateRequestsQueryService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param abilityFactory - Factory for role- and membership-aware CASL abilities.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly abilityFactory: CaslAbilityFactory,
  ) {
    super(prisma.updateRequest, {
      subject: CaslSubject.UpdateRequest,
      accessibleWhere: createAccessibleWhere<AppAbility, CaslSubject.UpdateRequest, CaslAction>({
        action: CaslAction.Read,
      }),
    });
  }

  /**
   * Resolve the caller's ability from persisted repository memberships.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns The CASL ability used for queries and decisions.
   */
  async getAbility(user: AuthenticatedUser): Promise<AppAbility> {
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
   * Convert caller filters into safe query options, newest requests first by default.
   *
   * @param query - Validated pagination, filters, sorting, and field selection.
   * @returns Query Kit options without unsupported predicates.
   * @throws BadRequestException - The query filters or sorts by an unsupported field.
   */
  toQueryOptions(query: UpdateRequestQueryDto): QueryOptions {
    const orders = query.orderBy ? [query.orderBy].flat() : [{ createdAt: 'desc' as const }];
    this.assertPublicFields(query.where ?? {});
    orders.forEach((order) => this.assertPublicFields(order));
    return {
      fields: query.fields,
      orderBy: [...orders, { id: 'asc' }],
      page: query.page,
      perPage: query.perPage,
      where: query.where,
    } as QueryOptions;
  }

  /**
   * Load one visible request with its complete history.
   *
   * @param id - Local identifier of the update request.
   * @param ability - Caller ability that restricts the result.
   * @returns The request, its history, and the management right of the caller.
   * @throws NotFoundException - The request does not exist or is not visible.
   */
  async findDetail(id: string, ability: AppAbility): Promise<UpdateRequestDetailDto> {
    const request = await this.prisma.updateRequest.findFirst({
      include: updateRequestDetailInclude,
      where: {
        AND: [
          { id },
          accessibleBy(ability, CaslAction.Read).ofType(
            CaslSubject.UpdateRequest as never,
          ) as Prisma.UpdateRequestWhereInput,
        ],
      },
    });
    if (!request) throw new NotFoundException('Update request not found.');
    const pullRequest = request.pullRequestNumber
      ? await this.prisma.pullRequest.findFirst({
          select: { url: true },
          where: { number: request.pullRequestNumber, repositoryId: request.repositoryId },
        })
      : null;
    return UpdateRequestDetailDto.fromDetailModel(request, {
      aiRepairBlocker: findAiRepairBlocker(request),
      canManage: ability.can(
        CaslAction.Update,
        subject(CaslSubject.UpdateRequest, { repositoryId: request.repositoryId }),
      ),
      pullRequestUrl: pullRequest?.url ?? null,
    });
  }

  /**
   * Reject filters and sort orders that use relations or internal fields.
   *
   * @param condition - Untrusted filter or sort object.
   * @returns No return value.
   * @throws BadRequestException - The condition uses an unsupported field.
   */
  private assertPublicFields(condition: unknown): void {
    if (typeof condition !== 'object' || condition === null) throw new BadRequestException('Invalid condition.');
    for (const [field, value] of Object.entries(condition)) {
      if (field === 'AND' || field === 'OR' || field === 'NOT')
        [value as unknown].flat().forEach((nested) => this.assertPublicFields(nested));
      else if (!publicFields.has(field)) throw new BadRequestException(`The field ${field} is not supported.`);
    }
  }
}
