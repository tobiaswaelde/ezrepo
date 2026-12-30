import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponses, ApiPaginatedResponse, ApiResourceQuery, ResourceQuery } from '@querry-kit/nest';

import { CaslAction } from '../../casl/casl-action.js';
import { CaslSubject } from '../../casl/casl-subject.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { GroupByQueryDto, GroupByResultDto } from '../../grouping/group-by.dto.js';
import { GroupQueryPipe, ListQueryPipe } from '../../query/list-query.pipe.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import {
  CreateNotificationChannelDto,
  NotificationChannelDto,
  type NotificationChannelWithRelations,
  NotificationRulePreviewDto,
  NotificationRulePreviewInputDto,
  UpdateNotificationChannelDto,
} from './dto/notification-channel.dto.js';
import { NotificationDeliveryDto } from './dto/notification-delivery.dto.js';
import { NotificationChannelQueryDto } from './dto/notification-query.dto.js';
import { notificationChannelGroupFields, NotificationChannelsQueryService } from './notification-query.service.js';
import { NotificationsService } from './notifications.service.js';

/** Fields that callers may filter and sort by. */
const channelFields = ['createdAt', 'deliveryMode', 'enabled', 'name', 'type', 'updatedAt'];

interface AuthenticatedRequest {
  user: AuthenticatedUser;
}

/** Provides configuration endpoints for global notification channels. */
@ApiTags('notifications')
@Authenticated()
@Controller('notification-channels')
export class NotificationsController {
  /**
   * Initialize NotificationsController with its required dependencies.
   *
   * @param notifications - Service managing channels and idempotent notification events.
   * @param channelQueries - Ability-aware notification channel query service.
   */
  constructor(
    private readonly notifications: NotificationsService,
    private readonly channelQueries: NotificationChannelsQueryService,
  ) {}

  /**
   * List repositories available as optional event filters.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @returns Repository choices available for notification filter configuration.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Get('manageable-repositories')
  @ApiOkResponse({ isArray: true })
  async manageableRepositories(@Req() request: AuthenticatedRequest) {
    return this.notifications.listFilterRepositories(request.user);
  }

  /**
   * Preview workflow subscriptions against existing synchronized runs without sending a notification.
   *
   * @param request - Incoming request with the authenticated administrator.
   * @param input - Draft event subscriptions to evaluate.
   * @returns Matching workflow runs and the completeness of the available data.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Post('preview')
  @ApiOperation({ summary: 'Preview workflow notification subscriptions' })
  @ApiOkResponse({ type: NotificationRulePreviewDto })
  async preview(
    @Req() request: AuthenticatedRequest,
    @Body() input: NotificationRulePreviewInputDto,
  ): Promise<NotificationRulePreviewDto> {
    return this.notifications.previewRules(request.user, input.eventSubscriptions);
  }

  /**
   * Query channels with server-side filtering, sorting and pagination.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param query - Validated filters, sorting, pagination, or time-range options.
   * @returns The visible resource page and its query metadata.
   */
  @Get('query')
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Visible notification channels.', model: NotificationChannelDto })
  async query(
    @Req() request: AuthenticatedRequest,
    @Query(new ListQueryPipe(channelFields, notificationChannelGroupFields)) query: NotificationChannelQueryDto,
  ) {
    const ability = await this.channelQueries.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: {
        eventSubscriptions: {
          include: { repositories: { select: { repositoryId: true } } },
          orderBy: { eventType: 'asc' },
        },
        recipients: { include: { user: { select: { id: true, username: true } } } },
      },
      map: (
        channel: Prisma.NotificationChannelGetPayload<{
          include: {
            eventSubscriptions: {
              include: { repositories: { select: { repositoryId: true } } };
            };
            recipients: { include: { user: { select: { id: true; username: true } } } };
          };
        }>,
      ) => NotificationChannelDto.fromModel(channel, ability.can(CaslAction.Manage, CaslSubject.NotificationChannel)),
      query: this.channelQueries.toQueryOptions(query),
      schema: {
        browserRecipients: true,
        canManage: true,
        createdAt: true,
        deliveryMode: true,
        enabled: true,
        id: true,
        name: true,
        eventSubscriptions: true,
        requiresReconfiguration: true,
        type: true,
        updatedAt: true,
        urgentSeverity: true,
        urlScheme: true,
      },
      service: this.channelQueries,
    });
  }

  /**
   * Group the visible notification channels by one field.
   *
   * @param request - HTTP request carrying the authenticated application user.
   * @param query - Grouping field, filters of the list, order, and range.
   * @returns One page of groups with their number of notification channels.
   * @throws BadRequestException - The grouping field, a filter, or the order is not supported.
   */
  @Get('query/group-by')
  @ApiOperation({ summary: 'Group visible notification channels' })
  @ApiOkResponse({ description: 'Groups of visible notification channels.', type: GroupByResultDto })
  @ApiErrorResponses({ badRequestDescription: 'Invalid grouping query.' })
  async groupBy(
    @Req() request: AuthenticatedRequest,
    @Query(new GroupQueryPipe(channelFields, notificationChannelGroupFields)) query: GroupByQueryDto,
  ): Promise<GroupByResultDto> {
    return this.channelQueries.queryGroups(query, await this.channelQueries.getReadAbility(request.user));
  }

  /**
   * List global channels visible to every authenticated caller.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @returns Safe global notification channel DTOs.
   */
  @Get()
  @ApiOperation({ summary: 'List visible notification channels' })
  @ApiOkResponse({ type: NotificationChannelDto, isArray: true })
  async list(@Req() request: AuthenticatedRequest): Promise<NotificationChannelDto[]> {
    return (await this.notifications.listChannels()).map((channel) => this.toDto(request.user, channel));
  }

  /**
   * Create a global channel as a system administrator.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param input - Channel name, transport settings, event subscriptions, and browser recipients.
   * @returns The created channel with safe transport and subscription metadata.
   * @throws ServiceUnavailableException - Browser push is not configured.
   * @throws ForbiddenException - System administrator access is required.
   * @throws BadRequestException - Notification events must not be repeated. One or more repository filters are invalid.
   * Workflow patterns are only supported for workflow events.
   */
  @Post()
  @ApiOperation({ summary: 'Create a notification channel' })
  @ApiOkResponse({ type: NotificationChannelDto })
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() input: CreateNotificationChannelDto,
  ): Promise<NotificationChannelDto> {
    return this.toDto(request.user, await this.notifications.createChannel(request.user, input));
  }

  /**
   * Send one immediate, non-retrying test notification and return its history record.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param id - Local identifier of the target record.
   * @returns The test delivery and its recorded attempt results.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Notification channel not found.
   * @throws Error - When an event delivery lacks its repository, event type, or source work item.
   */
  @Post(':id/test')
  @ApiOperation({ summary: 'Test one notification channel' })
  @ApiOkResponse({ type: NotificationDeliveryDto })
  async test(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<NotificationDeliveryDto> {
    return NotificationDeliveryDto.fromModel(await this.notifications.testChannel(request.user, id));
  }

  /**
   * Update a global channel as a system administrator.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param id - Local identifier of the target record.
   * @param input - Channel fields to replace; omitted values and write-only credentials are retained.
   * @returns The updated channel with safe transport and subscription metadata.
   * @throws ForbiddenException - Browser push channels do not accept destination configuration. Configure a replacement
   * Apprise URL before enabling this channel.
   * @throws NotFoundException - Notification channel not found.
   * @throws BadRequestException - Notification events must not be repeated. One or more repository filters are invalid.
   * Workflow patterns are only supported for workflow events.
   */
  @Patch(':id')
  @ApiOperation({ summary: 'Update a notification channel' })
  @ApiOkResponse({ type: NotificationChannelDto })
  async update(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateNotificationChannelDto,
  ): Promise<NotificationChannelDto> {
    return this.toDto(request.user, await this.notifications.updateChannel(request.user, id, input));
  }

  /**
   * Delete a global channel as a system administrator.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param id - Local identifier of the target record.
   * @returns A promise that resolves when the operation completes.
   * @throws ForbiddenException - System administrator access is required.
   * @throws NotFoundException - Notification channel not found.
   */
  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a notification channel' })
  @ApiNoContentResponse()
  async remove(@Req() request: AuthenticatedRequest, @Param('id', ParseUUIDPipe) id: string): Promise<void> {
    await this.notifications.deleteChannel(request.user, id);
  }

  /**
   * Map a channel together with the permission of the caller to manage it.
   *
   * @param user - Authenticated user receiving the channel.
   * @param channel - Loaded channel with its subscriptions and recipients.
   * @returns The public channel representation for this user.
   */
  private toDto(user: AuthenticatedUser, channel: NotificationChannelWithRelations): NotificationChannelDto {
    return NotificationChannelDto.fromModel(channel, user.role === 'SYSTEM_ADMIN');
  }
}
