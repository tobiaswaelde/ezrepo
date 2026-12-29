import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses, ApiPaginatedResponse, ApiResourceQuery, ResourceQuery } from '@querry-kit/nest';

import type { Prisma } from '../../generated/prisma/client.js';
import { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import { GroupQueryPipe, ListQueryPipe } from '../../query/list-query.pipe.js';
import { AcceptsApiToken } from '../api-tokens/accepts-api-token.decorator.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { WorkflowRunDto, type WorkflowRunResourceModel } from '../repositories/dto/resource.dto.js';
import { WorkflowRunQueryDto } from './dto/workflow-run-query.dto.js';
import {
  awaitingApprovalGroupFields,
  workflowRunGroupFields,
  WorkflowRunsQueryService,
} from './workflow-runs-query.service.js';

/** Fields that callers may filter and sort by. */
const workflowRunFields = [
  'awaitingApproval',
  'changeRequestNumber',
  'completedAt',
  'createdAt',
  'displayTitle',
  'durationMs',
  'event',
  'headBranch',
  'headSha',
  'providerCreatedAt',
  'repository.name',
  'repository.owner',
  'repository.providerAccount.providerType',
  'repositoryId',
  'startedAt',
  'status',
  'updatedAt',
  'url',
  'workflowId',
  'workflowName',
];

interface AuthenticatedRequest {
  user: AuthenticatedUser;
}

const workflowRunContextInclude = {
  repository: {
    select: {
      name: true,
      owner: true,
      providerAccount: { select: { providerType: true } },
    },
  },
} satisfies Prisma.WorkflowRunInclude;

/** Provides paginated workflow-run history and needs-attention views for repositories visible to the caller. */
@ApiTags('workflow-runs')
@Authenticated()
@Controller('workflow-runs')
export class WorkflowRunsController {
  /**
   * Initialize WorkflowRunsController with its required dependencies.
   *
   * @param workflowRuns - Ability-aware workflow-run query service.
   */
  constructor(private readonly workflowRuns: WorkflowRunsQueryService) {}

  /**
   * Query visible workflow runs with pagination, filtering, sorting, and workflow-name search.
   *
   * @param request - Authenticated request user.
   * @param query - Query Kit resource query parameters.
   * @returns A projected, paginated workflow-run response.
   */
  @Get()
  @AcceptsApiToken('workflow-runs:read')
  @ApiOperation({ summary: 'Query visible workflow runs' })
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Visible workflow runs.', model: WorkflowRunDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid workflow-run query.' })
  async query(
    @Req() request: AuthenticatedRequest,
    @Query(new ListQueryPipe(workflowRunFields, workflowRunGroupFields)) query: WorkflowRunQueryDto,
  ) {
    const ability = await this.workflowRuns.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: workflowRunContextInclude,
      map: (workflowRun: WorkflowRunResourceModel, currentAbility) =>
        WorkflowRunDto.fromModel(workflowRun, currentAbility),
      query: this.workflowRuns.toQueryOptions(query),
      schema: WorkflowRunDto,
      service: this.workflowRuns,
    });
  }

  /**
   * Group visible workflow runs by one field.
   *
   * @param request - Authenticated request user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of runs.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  @Get('group-by')
  @ApiOperation({ summary: 'Group visible workflow runs' })
  @ApiOkResponse({ description: 'Groups of visible workflow runs.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  async groupBy(
    @Req() request: AuthenticatedRequest,
    @Query(new GroupQueryPipe(workflowRunFields, workflowRunGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.workflowRuns.queryGroups(query, await this.workflowRuns.getReadAbility(request.user));
  }

  /**
   * Query the complete visible set of workflow contexts whose latest terminal run failed.
   *
   * @param request - Authenticated request user.
   * @param query - Query Kit resource query parameters.
   * @returns A projected, paginated needs-attention response.
   */
  @Get('needs-attention')
  @AcceptsApiToken('workflow-runs:read')
  @ApiOperation({ summary: 'Query visible workflow runs that need attention' })
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Visible latest terminal workflow failures.', model: WorkflowRunDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid needs-attention workflow-run query.' })
  async queryNeedsAttention(
    @Req() request: AuthenticatedRequest,
    @Query(new ListQueryPipe(workflowRunFields, workflowRunGroupFields)) query: WorkflowRunQueryDto,
  ) {
    const ability = await this.workflowRuns.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: workflowRunContextInclude,
      map: (workflowRun: WorkflowRunResourceModel, currentAbility) =>
        WorkflowRunDto.fromModel(workflowRun, currentAbility),
      query: await this.workflowRuns.toNeedsAttentionQueryOptions(query, ability),
      schema: WorkflowRunDto,
      service: this.workflowRuns,
    });
  }

  /**
   * Group visible workflow runs that need attention by one field.
   *
   * @param request - Authenticated request user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of runs.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  @Get('needs-attention/group-by')
  @ApiOperation({ summary: 'Group visible workflow runs that need attention' })
  @ApiOkResponse({ description: 'Groups of visible workflow runs that need attention.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  async groupNeedsAttention(
    @Req() request: AuthenticatedRequest,
    @Query(new GroupQueryPipe(workflowRunFields, workflowRunGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.workflowRuns.queryNeedsAttentionGroups(query, await this.workflowRuns.getReadAbility(request.user));
  }

  /**
   * Query the visible current workflow runs that wait for an approval.
   *
   * @param request - Authenticated request user.
   * @param query - Query Kit resource query parameters.
   * @returns A projected, paginated response of the approval queue.
   */
  @Get('awaiting-approval')
  @ApiOperation({ summary: 'Query visible workflow runs that wait for an approval' })
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Visible workflow runs that wait for an approval.', model: WorkflowRunDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid approval-queue query.' })
  async queryAwaitingApproval(
    @Req() request: AuthenticatedRequest,
    @Query(new ListQueryPipe(workflowRunFields, awaitingApprovalGroupFields)) query: WorkflowRunQueryDto,
  ) {
    const ability = await this.workflowRuns.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: workflowRunContextInclude,
      map: (workflowRun: WorkflowRunResourceModel, currentAbility) =>
        WorkflowRunDto.fromModel(workflowRun, currentAbility),
      query: await this.workflowRuns.toAwaitingApprovalQueryOptions(query, ability),
      schema: WorkflowRunDto,
      service: this.workflowRuns,
    });
  }

  /**
   * Group visible workflow runs that wait for an approval by one field.
   *
   * @param request - Authenticated request user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of runs.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  @Get('awaiting-approval/group-by')
  @ApiOperation({ summary: 'Group visible workflow runs that wait for an approval' })
  @ApiOkResponse({ description: 'Groups of visible workflow runs that wait for an approval.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  async groupAwaitingApproval(
    @Req() request: AuthenticatedRequest,
    @Query(new GroupQueryPipe(workflowRunFields, awaitingApprovalGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.workflowRuns.queryAwaitingApprovalGroups(query, await this.workflowRuns.getReadAbility(request.user));
  }
}
