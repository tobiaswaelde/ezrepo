import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiPaginatedResponse, ApiResourceQuery, ResourceQuery } from '@querry-kit/nest';

import { ListQueryPipe } from '../../query/list-query.pipe.js';
import { Authenticated } from '../auth/authenticated.decorator.js';
import type { AuthenticatedUser } from '../auth/types.js';
import { NotificationDeliveryDto } from './dto/notification-delivery.dto.js';
import { NotificationDeliveryQueryDto } from './dto/notification-query.dto.js';
import { NotificationDeliveriesQueryService } from './notification-query.service.js';
import { notificationDeliveryHistoryInclude, NotificationsService } from './notifications.service.js';

/** Fields that callers may filter and sort by. */
const deliveryFields = [
  'createdAt',
  'dueAt',
  'eventType',
  'kind',
  'nextAttemptAt',
  'notificationChannelId',
  'repository.name',
  'repository.owner',
  'repositoryId',
  'status',
  'updatedAt',
];

interface AuthenticatedRequest {
  user: AuthenticatedUser;
}

/** Exposes system-wide delivery history only to system administrators. */
@ApiTags('notifications')
@Authenticated()
@Controller('notification-deliveries')
export class NotificationDeliveriesController {
  /**
   * Initialize NotificationDeliveriesController with its required dependencies.
   *
   * @param notifications - Service managing channels and idempotent notification events.
   * @param deliveryQueries - Ability-aware notification delivery query service.
   */
  constructor(
    private readonly notifications: NotificationsService,
    private readonly deliveryQueries: NotificationDeliveriesQueryService,
  ) {}

  /**
   * Query authorized delivery history with server-side filtering, sorting and pagination.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param query - Validated filters, sorting, pagination, or time-range options.
   * @returns The visible resource page and its query metadata.
   */
  @Get('query')
  @ApiResourceQuery()
  @ApiPaginatedResponse({ description: 'Authorized notification delivery history.', model: NotificationDeliveryDto })
  async query(
    @Req() request: AuthenticatedRequest,
    @Query(new ListQueryPipe(deliveryFields)) query: NotificationDeliveryQueryDto,
  ) {
    const ability = await this.deliveryQueries.getReadAbility(request.user);
    return ResourceQuery.query({
      ability,
      include: notificationDeliveryHistoryInclude,
      map: (delivery: unknown) => NotificationDeliveryDto.fromModel(delivery as never),
      query: this.deliveryQueries.toQueryOptions(query),
      schema: {
        attempts: true,
        createdAt: true,
        dueAt: true,
        eventType: true,
        finalError: true,
        id: true,
        kind: true,
        nextAttemptAt: true,
        notificationChannelId: true,
        notificationChannelName: true,
        notificationChannelType: true,
        repositoryId: true,
        repositoryName: true,
        repositoryOwner: true,
        requestedByUsername: true,
        status: true,
        subjectKind: true,
        subjectTitle: true,
        subjectUrl: true,
        updatedAt: true,
      },
      service: this.deliveryQueries,
    });
  }

  /**
   * List delivery history visible to a system administrator.
   *
   * @param request - Incoming request with the authentication or webhook context required by this endpoint.
   * @param repositoryId - Optional local identifier of the tracked repository.
   * @returns Safe delivery history with attempt outcomes and event context.
   * @throws ForbiddenException - System administrator access is required.
   */
  @Get()
  @ApiOperation({ summary: 'List visible notification delivery history' })
  @ApiOkResponse({ type: NotificationDeliveryDto, isArray: true })
  async list(
    @Req() request: AuthenticatedRequest,
    @Query('repositoryId') repositoryId?: string,
  ): Promise<NotificationDeliveryDto[]> {
    return (await this.notifications.listDeliveryHistory(request.user, repositoryId)).map(
      NotificationDeliveryDto.fromModel,
    );
  }
}
