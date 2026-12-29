import { Controller, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, Req } from '@nestjs/common';
import { ApiAcceptedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses, ApiPaginatedResponse } from '@querry-kit/nest';

import { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import { GroupQueryPipe, ListQueryPipe } from '../../query/list-query.pipe.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import {
  RepositorySyncJobDto,
  RepositorySyncJobQueryDto,
  RepositorySyncJobStartDto,
  RepositorySyncJobSummaryDto,
} from './dto/repository-sync-job.dto.js';
import { repositorySyncJobGroupFields, RepositorySyncJobsService } from './repository-sync-jobs.service.js';

/** Fields that callers may filter and sort by. */
const jobFields = [
  'name',
  'owner',
  'providerAccount.displayName',
  'syncRequest.attempt',
  'syncRequest.requestedAt',
  'syncRequest.runAfter',
  'syncRequest.startedAt',
  'syncRequest.status',
];

/** Exposes the read-only provider synchronization queue and administrator start actions. */
@ApiTags('jobs')
@Authenticated()
@Controller('jobs/repository-sync')
export class RepositorySyncJobsController {
  /**
   * Initialize RepositorySyncJobsController with its required dependencies.
   *
   * @param jobs - Service listing visible synchronization jobs and enqueuing manual starts.
   */
  constructor(private readonly jobs: RepositorySyncJobsService) {}

  /**
   * Query visible records with filtering, sorting, and pagination.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param query - Repository search text and pagination options for visible synchronization jobs.
   * @returns The visible resource page and its query metadata.
   */
  @Get()
  @ApiOperation({ summary: 'Query visible repository synchronization jobs' })
  @ApiPaginatedResponse({ description: 'Visible repository synchronization jobs.', model: RepositorySyncJobDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid repository synchronization job query.' })
  query(
    @Req() request: { user: AuthenticatedUser },
    @Query(new ListQueryPipe(jobFields, repositorySyncJobGroupFields)) query: RepositorySyncJobQueryDto,
  ) {
    return this.jobs.query(request.user, query);
  }

  /**
   * Group the visible repository jobs by one field.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of jobs.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  @Get('group-by')
  @ApiOperation({ summary: 'Group visible repository jobs' })
  @ApiOkResponse({ description: 'Groups of visible repository jobs.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  groupBy(
    @Req() request: { user: AuthenticatedUser },
    @Query(new GroupQueryPipe(jobFields, repositorySyncJobGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.jobs.queryGroups(request.user, query);
  }

  /**
   * Count the current states of records visible to the authenticated user.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @returns State counts restricted to the resources visible to the caller.
   */
  @Get('summary')
  @ApiOkResponse({ type: RepositorySyncJobSummaryDto })
  summary(@Req() request: { user: AuthenticatedUser }): Promise<RepositorySyncJobSummaryDto> {
    return this.jobs.summary(request.user);
  }

  /**
   * Enqueue available repositories for manual synchronization after administrator authorization.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @returns A response containing the number of repositories queued for synchronization.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Post('run')
  @HttpCode(202)
  @ApiAcceptedResponse({ type: RepositorySyncJobStartDto })
  async runAll(@Req() request: { user: AuthenticatedUser }): Promise<RepositorySyncJobStartDto> {
    this.assertAdministrator(request.user);
    return { queuedCount: await this.jobs.startAll() };
  }

  /**
   * Enqueue a selected repository for manual synchronization after administrator authorization.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @returns A response containing the number of requests accepted for the selected repository.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Repository synchronization job not found.
   */
  @Post(':repositoryId/run')
  @HttpCode(202)
  @ApiAcceptedResponse({ type: RepositorySyncJobStartDto })
  async run(
    @Req() request: { user: AuthenticatedUser },
    @Param('repositoryId', ParseUUIDPipe) repositoryId: string,
  ): Promise<RepositorySyncJobStartDto> {
    this.assertAdministrator(request.user);
    return { queuedCount: await this.jobs.start(repositoryId) };
  }

  /**
   * Require system administrator access before starting repository synchronization.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns No return value.
   * @throws ForbiddenException - System administrator access is required.
   */
  private assertAdministrator(user: AuthenticatedUser): void {
    if (user.role !== 'SYSTEM_ADMIN') throw new ForbiddenException('System administrator access is required.');
  }
}
