import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorResponses,
  ApiPaginatedResponse,
  ApiResourceQuery,
  QueryTransformPipe,
  ResourceQuery,
} from '@querry-kit/nest';

import { AcceptsApiToken } from '../api-tokens/accepts-api-token.decorator.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { UpdateRequestQueryDto } from './dto/update-request-query.dto.js';
import {
  ConfirmUpdateCommitDto,
  CreateUpdateRequestDto,
  UpdateRepositoryStatusDto,
  UpdateRequestDetailDto,
  UpdateRequestDto,
  updateRequestInclude,
  type UpdateRequestModel,
} from './dto/update-request.dto.js';
import { UpdateEligibilityService } from './update-eligibility.service.js';
import { UpdateRequestsQueryService } from './update-requests-query.service.js';
import { UpdateRequestsService } from './update-requests.service.js';

/** Provides approvals, confirmations, and the history of package updates. */
@ApiTags('update-requests')
@Authenticated()
@Controller('update-requests')
export class UpdateRequestsController {
  /**
   * Initialize UpdateRequestsController with its required dependencies.
   *
   * @param requests - Service recording the decisions of users.
   * @param queries - Permission-aware update-request query service.
   * @param eligibility - Service reporting where updates can be approved.
   */
  constructor(
    private readonly requests: UpdateRequestsService,
    private readonly queries: UpdateRequestsQueryService,
    private readonly eligibility: UpdateEligibilityService,
  ) {}

  /**
   * Query visible update requests, newest first by default.
   *
   * @param request - Authenticated request.
   * @param query - Validated pagination, filtering, and sorting options.
   * @returns Permission-scoped page of update requests.
   * @throws BadRequestException - The query filters or sorts by an unsupported field.
   */
  @Get()
  @AcceptsApiToken('packages:read')
  @ApiOperation({ summary: 'Query update requests' })
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Visible update requests.', model: UpdateRequestDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid update-request query.' })
  async query(
    @Req() request: { user: AuthenticatedUser },
    @Query(new QueryTransformPipe()) query: UpdateRequestQueryDto,
  ) {
    return ResourceQuery.query({
      ability: await this.queries.getAbility(request.user),
      include: updateRequestInclude,
      map: (model: UpdateRequestModel) => UpdateRequestDto.fromModel(model),
      query: this.queries.toQueryOptions(query),
      schema: UpdateRequestDto,
      service: this.queries,
    });
  }

  /**
   * Report in which visible repositories updates can be approved.
   *
   * @param request - Authenticated request.
   * @returns Blocking reason, management right, and last runner contact per repository.
   */
  @Get('repositories')
  @ApiOperation({ summary: 'List repositories with their update availability' })
  @ApiOkResponse({ isArray: true, type: UpdateRepositoryStatusDto })
  async repositories(@Req() request: { user: AuthenticatedUser }): Promise<UpdateRepositoryStatusDto[]> {
    return this.eligibility.list(await this.queries.getAbility(request.user));
  }

  /**
   * Get one visible update request with its history.
   *
   * @param request - Authenticated request.
   * @param id - Local identifier of the update request.
   * @returns The request with its decisions and steps.
   * @throws NotFoundException - The request does not exist or is not visible.
   */
  @Get(':id')
  @AcceptsApiToken('packages:read')
  @ApiOperation({ summary: 'Get an update request with its history' })
  @ApiOkResponse({ type: UpdateRequestDetailDto })
  async findById(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UpdateRequestDetailDto> {
    return this.queries.findDetail(id, await this.queries.getAbility(request.user));
  }

  /**
   * Approve one major update or a bundle of patch and minor updates.
   *
   * @param request - Authenticated request.
   * @param body - Package updates to approve.
   * @returns The queued request.
   * @throws NotFoundException - An update is unavailable or not visible.
   * @throws BadRequestException - The updates cannot be approved together.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The repository blocks updates, or an update is already in progress.
   */
  @Post()
  @ApiOperation({ summary: 'Approve package updates' })
  @ApiCreatedResponse({ type: UpdateRequestDetailDto })
  async approve(
    @Req() request: { user: AuthenticatedUser },
    @Body() body: CreateUpdateRequestDto,
  ): Promise<UpdateRequestDetailDto> {
    const ability = await this.queries.getAbility(request.user);
    return this.queries.findDetail(await this.requests.approve(request.user, ability, body.packageUpdateIds), ability);
  }

  /**
   * Cancel an active update request without changing its pull request.
   *
   * @param request - Authenticated request.
   * @param id - Local identifier of the update request.
   * @returns The cancelled request.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The request is finished, or its merge is already running.
   */
  @Post(':id/cancel')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cancel an update request' })
  @ApiOkResponse({ type: UpdateRequestDetailDto })
  async cancel(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<UpdateRequestDetailDto> {
    const ability = await this.queries.getAbility(request.user);
    await this.requests.cancel(request.user, ability, id);
    return this.queries.findDetail(id, ability);
  }

  /**
   * Confirm the merge of the displayed commit.
   *
   * @param request - Authenticated request.
   * @param id - Local identifier of the update request.
   * @param body - Commit that the user confirms.
   * @returns The request with its queued merge.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The request does not wait for a confirmation, or its commit changed.
   */
  @Post(':id/merge')
  @HttpCode(200)
  @ApiOperation({ summary: 'Confirm the merge of an update request' })
  @ApiOkResponse({ type: UpdateRequestDetailDto })
  async confirmMerge(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmUpdateCommitDto,
  ): Promise<UpdateRequestDetailDto> {
    const ability = await this.queries.getAbility(request.user);
    await this.requests.confirmMerge(request.user, ability, id, body.headSha);
    return this.queries.findDetail(id, ability);
  }

  /**
   * Allow one AI attempt to repair the displayed commit.
   *
   * @param request - Authenticated request.
   * @param id - Local identifier of the update request.
   * @param body - Commit that the user has seen.
   * @returns The request with its queued AI repair.
   * @throws NotFoundException - The request does not exist or is not visible.
   * @throws ForbiddenException - The user does not manage the repository.
   * @throws ConflictException - The request needs no help, permits no attempt, or its commit changed.
   */
  @Post(':id/ai-repair')
  @HttpCode(200)
  @ApiOperation({ summary: 'Allow one AI repair of an update request' })
  @ApiOkResponse({ type: UpdateRequestDetailDto })
  async allowAiRepair(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ConfirmUpdateCommitDto,
  ): Promise<UpdateRequestDetailDto> {
    const ability = await this.queries.getAbility(request.user);
    await this.requests.allowAiRepair(request.user, ability, id, body.headSha);
    return this.queries.findDetail(id, ability);
  }
}
