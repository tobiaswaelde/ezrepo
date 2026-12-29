import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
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
import { PackageUpdateQueryDto } from './dto/package-update-query.dto.js';
import {
  PackageUpdateDto,
  PackageUpdateOverviewDto,
  type PackageUpdateResourceModel,
} from './dto/package-update.dto.js';
import { PackageUpdatesQueryService } from './package-updates-query.service.js';

/** Provides the permission-aware overview of available package updates. */
@ApiTags('package-updates')
@Authenticated()
@Controller('package-updates')
export class PackageUpdatesController {
  /**
   * Initialize PackageUpdatesController with its required dependencies.
   *
   * @param updates - Permission-aware package-update query service.
   */
  constructor(private readonly updates: PackageUpdatesQueryService) {}

  /**
   * Query available updates; visible security updates come first by default.
   *
   * @param request - Authenticated request.
   * @param query - Validated pagination, filtering, and sorting options.
   * @returns Permission-scoped page of package updates.
   * @throws BadRequestException - The query filters or sorts by an unsupported field.
   */
  @Get()
  @AcceptsApiToken('packages:read')
  @ApiOperation({ summary: 'Query available package updates' })
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Visible package updates.', model: PackageUpdateDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid package-update query.' })
  async query(
    @Req() request: { user: AuthenticatedUser },
    @Query(new QueryTransformPipe()) query: PackageUpdateQueryDto,
  ) {
    const ability = await this.updates.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: {
        activeRequestItem: { select: { updateRequestId: true } },
        repository: { select: { name: true, owner: true } },
      },
      map: (update: PackageUpdateResourceModel) => PackageUpdateDto.fromModel(update, ability),
      query: this.updates.toQueryOptions(query, ability),
      schema: PackageUpdateDto,
      service: this.updates,
    });
  }

  /**
   * Summarize available updates and the age of their inventories.
   *
   * @param request - Authenticated request.
   * @returns Permission-scoped counters, package managers, and inventory ages.
   */
  @Get('overview')
  @AcceptsApiToken('packages:read')
  @ApiOperation({ summary: 'Summarize available package updates' })
  @ApiOkResponse({ type: PackageUpdateOverviewDto })
  async overview(@Req() request: { user: AuthenticatedUser }): Promise<PackageUpdateOverviewDto> {
    return this.updates.overview(await this.updates.getReadAbility(request.user));
  }
}
