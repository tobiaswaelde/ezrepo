import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation } from '@nestjs/swagger';
import { ApiErrorResponses, ApiPaginatedResponse, ApiResourceQuery, ResourceQuery } from '@querry-kit/nest';

import { IsBoolean, IsEnum, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import type { ProviderAccount } from '../../generated/prisma/client.js';
import { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import { GroupQueryPipe, ListQueryPipe } from '../../query/list-query.pipe.js';

import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { ProviderAccountDto, RepositoryDto } from '../repositories/dto/resource.dto.js';
import { ProviderAccountQueryDto } from './dto/provider-account-query.dto.js';
import { StartProviderOAuthDto, type ProviderOAuthAuthorizationDto } from './dto/provider-oauth.dto.js';
import { ProviderRepositoryDto } from './dto/provider-repository.dto.js';
import { providerAccountGroupFields, ProviderAccountsQueryService } from './provider-accounts-query.service.js';
import { ProviderAccountsService } from './provider-accounts.service.js';
import { ProviderOAuthService } from './provider-oauth.service.js';

/** Fields that callers may filter and sort by. */
const providerAccountFields = [
  'baseUrl',
  'createdAt',
  'displayName',
  'enabled',
  'lastSyncAt',
  'providerType',
  'updatedAt',
];

class CreateProviderAccountDto {
  @IsEnum(['GITHUB', 'GITLAB', 'FORGEJO', 'GITEA']) providerType!: 'GITHUB' | 'GITLAB' | 'FORGEJO' | 'GITEA';
  @IsString() @MaxLength(255) displayName!: string;
  @IsString() @MinLength(1) @MaxLength(4096) accessToken!: string;
  @IsOptional() @IsUrl() baseUrl?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
}

class UpdateProviderAccountDto {
  @IsOptional() @IsString() @MaxLength(255) displayName?: string;
  @IsOptional() @IsUrl() baseUrl?: string | null;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsString() @MinLength(1) @MaxLength(4096) accessToken?: string;
}

class CreateTrackedRepositoryDto {
  @IsString() @MinLength(1) @MaxLength(255) providerRepositoryId!: string;
}
@Authenticated()
@Controller('provider-accounts')
export class ProviderAccountsController {
  /**
   * Initialize ProviderAccountsController with its required dependencies.
   *
   * @param accounts - Service managing local provider accounts and repository discovery.
   * @param accountQueries - Ability-aware provider account query service.
   * @param oauth - Service coordinating provider OAuth authorization and completion.
   */
  constructor(
    private readonly accounts: ProviderAccountsService,
    private readonly accountQueries: ProviderAccountsQueryService,
    private readonly oauth: ProviderOAuthService,
  ) {}

  /**
   * Query provider accounts with server-side filtering, sorting, field selection, and pagination.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param query - Validated filters, sorting, pagination, or time-range options.
   * @returns The visible resource page and its query metadata.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Get()
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Configured provider accounts.', model: ProviderAccountDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid provider-account query.' })
  async query(
    @Req() req: { user: AuthenticatedUser },
    @Query(new ListQueryPipe(providerAccountFields, providerAccountGroupFields)) query: ProviderAccountQueryDto,
  ) {
    const ability = this.accountQueries.getReadAbility(req.user);
    return ResourceQuery.query({
      ability,
      map: (account: ProviderAccount, currentAbility) => ProviderAccountDto.fromModel(account, currentAbility),
      query: this.accountQueries.toQueryOptions(query),
      schema: ProviderAccountDto,
      service: this.accountQueries,
    });
  }

  /**
   * Group the visible provider accounts by one field.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of provider accounts.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Get('group-by')
  @ApiOperation({ summary: 'Group visible provider accounts' })
  @ApiOkResponse({ description: 'Groups of visible provider accounts.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  async groupBy(
    @Req() req: { user: AuthenticatedUser },
    @Query(new GroupQueryPipe(providerAccountFields, providerAccountGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.accountQueries.queryGroups(query, this.accountQueries.getReadAbility(req.user));
  }

  /**
   * Returns providers for which this installation has a configured OAuth client.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @returns The provider types with OAuth credentials configured.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Get('authentication-options') authenticationOptions(@Req() req: { user: AuthenticatedUser }): {
    oauthProviderTypes: Array<'GITHUB' | 'GITLAB' | 'FORGEJO'>;
  } {
    this.accounts.assertAdmin(req.user);
    return { oauthProviderTypes: this.oauth.availableProviderTypes() };
  }
  /**
   * Discover repositories accessible through an enabled provider account.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param providerAccountId - Local identifier of the provider account.
   * @returns Discovered provider repositories with local tracking indicators.
   * @throws ForbiddenException - System administrator access is required.
   * @throws BadRequestException - Provider account is disabled.
   * @throws NotFoundException - Provider account not found.
   * @throws ProviderRequestError - When a provider read fails, including rate limiting; status and retry metadata are
   * preserved.
   * @throws TypeError - When the provider request fails at the network layer.
   * @throws Error - When no adapter is registered for the requested provider type.
   */
  @Get(':id/repositories')
  async listRepositories(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) providerAccountId: string,
  ): Promise<ProviderRepositoryDto[]> {
    return (await this.accounts.listAvailableRepositories(req.user, providerAccountId)).map((repository) =>
      ProviderRepositoryDto.fromProvider(repository, repository.tracked),
    );
  }
  /**
   * Adds a provider account with a manually supplied personal access token.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param body - Validated request body for the operation.
   * @returns The safe representation of the created resource.
   * @throws BadRequestException - A Gitea base URL is required.
   * @throws ForbiddenException - System administrator access is required.
   * @throws ProviderRequestError - When a provider read fails, including rate limiting; status and retry metadata are
   * preserved.
   * @throws TypeError - When the provider request fails at the network layer.
   * @throws Error - When no adapter is registered for the requested provider type.
   */
  @Post() async create(
    @Req() req: { user: AuthenticatedUser },
    @Body() body: CreateProviderAccountDto,
  ): Promise<ProviderAccountDto> {
    return ProviderAccountDto.fromModel(await this.accounts.create(req.user, body));
  }
  /**
   * Add one repository selected from the provider's live repository list.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param providerAccountId - Local identifier of the provider account.
   * @param body - Validated request body for the operation.
   * @returns The newly tracked repository with its initial synchronization queued.
   * @throws NotFoundException - When the selected repository is not accessible through the provider account.
   * @throws ForbiddenException - System administrator access is required.
   * @throws BadRequestException - Provider account is disabled.
   * @throws ProviderRequestError - When a provider read fails, including rate limiting; status and retry metadata are
   * preserved.
   * @throws TypeError - When the provider request fails at the network layer.
   * @throws Error - When no adapter is registered for the requested provider type.
   */
  @Post(':id/repositories')
  async addRepository(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) providerAccountId: string,
    @Body() body: CreateTrackedRepositoryDto,
  ): Promise<RepositoryDto> {
    return RepositoryDto.fromModel(
      await this.accounts.addRepository(req.user, providerAccountId, body.providerRepositoryId),
    );
  }
  /**
   * Starts an OAuth authorization for a new provider account.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param body - Validated request body for the operation.
   * @returns The provider authorization URL carrying signed callback state.
   * @throws ForbiddenException - System administrator access is required.
   * @throws BadRequestException - OAuth is not configured for this provider.
   */
  @Post('oauth/authorize') async authorize(
    @Req() req: { user: AuthenticatedUser },
    @Body() body: StartProviderOAuthDto,
  ): Promise<ProviderOAuthAuthorizationDto> {
    return this.oauth.start(req.user, body);
  }
  /**
   * Update the selected local resource after authorization and validation.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param id - Local identifier of the target record.
   * @param body - Validated request body for the operation.
   * @returns The updated resource projected into its public representation.
   * @throws BadRequestException - A Gitea base URL is required.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Provider account not found.
   */
  @Patch(':id') async update(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateProviderAccountDto,
  ): Promise<ProviderAccountDto> {
    return ProviderAccountDto.fromModel(await this.accounts.update(req.user, id, body));
  }
  /**
   * Delete the selected local provider account and its dependent tracked data.
   *
   * @param req - HTTP request carrying the authenticated application user.
   * @param id - Local identifier of the target record.
   * @returns A promise that resolves when the operation completes.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Provider account not found.
   */
  @Delete(':id') @HttpCode(204) async remove(
    @Req() req: { user: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.accounts.remove(req.user, id);
  }
}
