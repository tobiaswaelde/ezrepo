import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse } from '@nestjs/swagger';
import { ApiErrorResponses, ApiPaginatedResponse, ApiResourceQuery, ResourceQuery } from '@querry-kit/nest';
import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';

import { ENV } from '../../config/env.js';
import { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { GroupQueryPipe, ListQueryPipe } from '../../query/list-query.pipe.js';
import { AcceptsApiToken } from '../api-tokens/accepts-api-token.decorator.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { RepositoryQueryDto } from './dto/repository-query.dto.js';
import { RepositoryWebhookConfigurationDto } from './dto/repository-webhook-configuration.dto.js';
import {
  RepositoryDetailDto,
  RepositoryDto,
  RepositoryMembershipDto,
  WorkflowFilterDto,
  type RepositoryResourceModel,
} from './dto/resource.dto.js';
import { RepositoriesQueryService, repositoryGroupFields } from './repositories-query.service.js';
import { RepositoryConfigurationService } from './repository-configuration.service.js';

/** Fields that callers may filter and sort by. */
const repositoryFields = [
  'createdAt',
  'enabled',
  'issueRetentionDays',
  'lastSyncAt',
  'name',
  'owner',
  'providerAccount.providerType',
  'providerAccountId',
  'pullRequestRetentionDays',
  'updatedAt',
  'updatesEnabled',
  'url',
  'workflowRunRetentionDays',
];

export class UpdateRepositoryDto {
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsBoolean() updatesEnabled?: boolean;
  @IsOptional() @IsBoolean() labelsEnabled?: boolean;
  @IsOptional() @IsBoolean() mergesEnabled?: boolean;
  @IsOptional()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/)
  codingProjectKey?: string | null;
  @ValidateIf((_, value) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(240)
  aiTimeLimitMinutes?: number;
  @IsOptional() @IsInt() @Min(1) @Max(3650) issueRetentionDays?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(3650) pullRequestRetentionDays?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(3650) workflowRunRetentionDays?: number | null;
}

class CreateWorkflowFilterDto {
  @IsEnum(['ALLOW', 'DENY']) mode!: 'ALLOW' | 'DENY';
  @IsString() @MaxLength(1024) pattern!: string;
}

class UpsertRepositoryMembershipDto {
  @IsEnum(['VIEWER', 'MANAGER']) role!: 'VIEWER' | 'MANAGER';
}

class SetRepositoryWebhookSecretDto {
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MinLength(1)
  @MaxLength(4096)
  webhookSecret!: string;
}

const repositoryFieldSchema = {
  aiTimeLimitMinutes: true,
  codingProjectKey: true,
  enabled: true,
  id: true,
  issueRetentionDays: true,
  labelsEnabledAt: true,
  lastSyncAt: true,
  members: true,
  mergesEnabledAt: true,
  name: true,
  owner: true,
  providerAccountId: true,
  providerRepositoryId: true,
  pullRequestRetentionDays: true,
  updatesEnabled: true,
  url: true,
  workflowRunCount: true,
  workflowRunRetentionDays: true,
} as const;

/**
 * Decide how a switch changes the activation time of an automation.
 *
 * @param enabledAt - Current start of the automation, or null while it is disabled.
 * @param enabled - Requested state, if the request contains one.
 * @returns The new value, or undefined when the automation already has the requested state.
 */
function resolveActivation(enabledAt: Date | null, enabled?: boolean | null): Date | null | undefined {
  if (enabled === undefined || enabled === null || enabled === Boolean(enabledAt)) return undefined;
  return enabled ? new Date() : null;
}

/** Provides permission-scoped repository reads and administrator-only configuration. */
@Authenticated()
@Controller('repositories')
export class RepositoriesController {
  /**
   * Initialize RepositoriesController with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param configuration - Service managing repository membership, filters, and webhook settings.
   * @param repositories - Ability-aware repository query service.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly configuration: RepositoryConfigurationService,
    private readonly repositories: RepositoriesQueryService,
  ) {}

  /**
   * Query repositories with server-side filtering, sorting, field selection, and pagination.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param query - Validated filters, sorting, pagination, or time-range options.
   * @returns The visible resource page and its query metadata.
   */
  @Get()
  @AcceptsApiToken('repositories:read')
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Tracked repositories.', model: RepositoryDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid repository query.' })
  async query(
    @Req() request: { user: AuthenticatedUser },
    @Query(new ListQueryPipe(repositoryFields, repositoryGroupFields)) query: RepositoryQueryDto,
  ) {
    const ability = await this.repositories.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: {
        _count: { select: { workflowRuns: true } },
        memberships: {
          orderBy: { user: { username: 'asc' } },
          select: {
            userId: true,
            user: {
              select: { avatar: { select: { updatedAt: true } }, firstName: true, lastName: true, username: true },
            },
          },
        },
      },
      map: (repository: RepositoryResourceModel, currentAbility) => RepositoryDto.fromModel(repository, currentAbility),
      query: this.repositories.toQueryOptions(query),
      schema: repositoryFieldSchema,
      service: this.repositories,
    });
  }

  /**
   * Group the visible repositories by one field.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of repositories.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  @Get('group-by')
  @ApiOkResponse({ description: 'Groups of tracked repositories.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  async groupBy(
    @Req() request: { user: AuthenticatedUser },
    @Query(new GroupQueryPipe(repositoryFields, repositoryGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.repositories.queryGroups(query, await this.repositories.getReadAbility(request.user));
  }

  /**
   * Return safe webhook setup metadata for all tracked repositories.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @returns Webhook setup metadata without signing secrets.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Get('webhook-configurations')
  @ApiOkResponse({ type: RepositoryWebhookConfigurationDto, isArray: true })
  async webhookConfigurations(
    @Req() request: { user: AuthenticatedUser },
  ): Promise<RepositoryWebhookConfigurationDto[]> {
    return this.configuration.listWebhookConfigurations(request.user);
  }

  /**
   * Get one repository when it is visible to the authenticated user.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param id - Local identifier of the target record.
   * @returns The safe detail DTO for the visible resource.
   * @throws NotFoundException - When the resource is missing or not visible to the authenticated user.
   */
  @Get(':id')
  @AcceptsApiToken('repositories:read')
  @ApiOkResponse({ type: RepositoryDetailDto })
  async findById(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<RepositoryDetailDto> {
    const ability = await this.repositories.getReadAbility(request.user);
    return RepositoryDetailDto.fromDetailModel(
      await this.repositories.findById<RepositoryResourceModel>(
        id,
        {
          include: {
            _count: { select: { workflowRuns: true } },
            memberships: {
              orderBy: { user: { username: 'asc' } },
              select: {
                userId: true,
                user: {
                  select: { avatar: { select: { updatedAt: true } }, firstName: true, lastName: true, username: true },
                },
              },
            },
            securityAlertSyncStates: { select: { availability: true, kind: true } },
            syncRequest: true,
          },
        },
        ability,
      ),
      ENV.SCHEDULER_SYNC_INTERVAL_SECONDS,
      ability,
    );
  }

  /**
   * List all workflow filters configured for one repository.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @returns The repository workflow filters in stable order.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Repository not found.
   */
  @Get(':id/workflow-filters')
  async listWorkflowFilters(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
  ): Promise<WorkflowFilterDto[]> {
    return (await this.configuration.listWorkflowFilters(request.user, repositoryId)).map((filter) =>
      WorkflowFilterDto.fromModel(filter),
    );
  }

  /**
   * Add a validated workflow filter for one repository.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @param body - Validated request body for the operation.
   * @returns The validated workflow filter persisted for the repository.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Repository not found.
   * @throws BadRequestException - Workflow filter patterns must not be empty. Workflow filter pattern is invalid.
   */
  @Post(':id/workflow-filters')
  async createWorkflowFilter(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
    @Body() body: CreateWorkflowFilterDto,
  ): Promise<WorkflowFilterDto> {
    return WorkflowFilterDto.fromModel(await this.configuration.createWorkflowFilter(request.user, repositoryId, body));
  }

  /**
   * Remove one workflow filter from the selected repository.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @param filterId - Identifier of the filter belonging to the selected repository.
   * @returns A promise that resolves when the operation completes.
   * @throws NotFoundException - Workflow filter not found.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Delete(':id/workflow-filters/:filterId')
  @HttpCode(204)
  async deleteWorkflowFilter(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
    @Param('filterId', ParseUUIDPipe) filterId: string,
  ): Promise<void> {
    await this.configuration.deleteWorkflowFilter(request.user, repositoryId, filterId);
  }

  /**
   * List every user assigned to one repository.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @returns Repository memberships with safe user profile metadata.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Repository not found.
   */
  @Get(':id/memberships')
  async listMemberships(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
  ): Promise<RepositoryMembershipDto[]> {
    return (await this.configuration.listMemberships(request.user, repositoryId)).map((membership) =>
      RepositoryMembershipDto.fromModel(membership),
    );
  }

  /**
   * Add or update one repository member role.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @param userId - Local user identifier targeted by the operation.
   * @param body - Validated request body for the operation.
   * @returns The persisted membership with safe user profile metadata.
   * @throws NotFoundException - User not found.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Put(':id/memberships/:userId')
  async upsertMembership(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() body: UpsertRepositoryMembershipDto,
  ): Promise<RepositoryMembershipDto> {
    return RepositoryMembershipDto.fromModel(
      await this.configuration.upsertMembership(request.user, repositoryId, { ...body, userId }),
    );
  }

  /**
   * Remove one user's access to the selected repository.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @param userId - Local user identifier targeted by the operation.
   * @returns A promise that resolves when the operation completes.
   * @throws NotFoundException - Repository membership not found.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Delete(':id/memberships/:userId')
  @HttpCode(204)
  async deleteMembership(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<void> {
    await this.configuration.deleteMembership(request.user, repositoryId, userId);
  }

  /**
   * Store or rotate the selected repository's webhook signing secret.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @param body - Validated request body for the operation.
   * @returns Safe webhook setup metadata after the secret is persisted.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Repository not found.
   */
  @Put(':id/webhook-configuration')
  @ApiOkResponse({ type: RepositoryWebhookConfigurationDto })
  async setWebhookSecret(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
    @Body() body: SetRepositoryWebhookSecretDto,
  ): Promise<RepositoryWebhookConfigurationDto> {
    return this.configuration.setWebhookSecret(request.user, repositoryId, body.webhookSecret);
  }

  /**
   * Remove the selected repository's webhook signing secret.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param repositoryId - Local identifier of the tracked repository.
   * @returns A promise that resolves when the operation completes.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Repository not found.
   */
  @Delete(':id/webhook-configuration')
  @HttpCode(204)
  @ApiNoContentResponse()
  async clearWebhookSecret(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) repositoryId: string,
  ): Promise<void> {
    await this.configuration.clearWebhookSecret(request.user, repositoryId);
  }

  /**
   * Update the selected local resource after authorization and validation.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param id - Local identifier of the target record.
   * @param body - Validated request body for the operation.
   * @returns The updated resource projected into its public representation.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Patch(':id') async update(
    @Req() request: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateRepositoryDto,
  ): Promise<RepositoryDto> {
    this.assertAdmin(request.user);
    const { labelsEnabled, mergesEnabled, ...settings } = body;
    const repository = await this.prisma.repository.update({ where: { id }, data: settings });
    const labelsEnabledAt = resolveActivation(repository.labelsEnabledAt, labelsEnabled);
    const mergesEnabledAt = resolveActivation(repository.mergesEnabledAt, mergesEnabled);
    if (labelsEnabledAt === undefined && mergesEnabledAt === undefined) return RepositoryDto.fromModel(repository);
    return RepositoryDto.fromModel(
      await this.prisma.repository.update({ data: { labelsEnabledAt, mergesEnabledAt }, where: { id } }),
    );
  }
  /**
   * Require the system administrator role before applying an administrative operation.
   *
   * @param user - Authenticated user whose identity and permissions apply to the operation.
   * @returns No return value.
   * @throws ForbiddenException - System administrator access is required.
   */
  private assertAdmin(user: AuthenticatedUser): void {
    if (user.role !== 'SYSTEM_ADMIN') throw new ForbiddenException('System administrator access is required.');
  }
}
