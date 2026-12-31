import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';

import { ENV } from '../../config/env.js';
import {
  NotificationChannelType,
  NotificationDeliveryKind,
  NotificationDeliveryStatus,
  type Prisma,
} from '../../generated/prisma/client.js';
import { JobRunnerService } from '../../jobs/job-runner.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { whereWorkItemView } from '../work-item-workflow/work-item-view.js';
import { AppriseDeliveryError } from './apprise-delivery-error.js';
import { AppriseNotificationAdapter } from './apprise-notification.adapter.js';
import { BrowserPushService } from './browser-push.service.js';
import { groupBy } from './group-by.js';
import type { NotificationContent, NotificationPayload } from './notification-channel-adapter.js';
import { packageUpdateSubject, updateRequestSubject, workItemUrl } from './update-subject.js';

const deliveryInclude = {
  attempts: { orderBy: { createdAt: 'desc' } },
  issue: true,
  notificationChannel: {
    include: { recipients: { include: { user: { select: { id: true, username: true } } } } },
  },
  packageUpdate: true,
  pullRequest: true,
  repository: { include: { providerAccount: true } },
  securityAlert: true,
  updateRequest: { include: { items: true } },
  workItem: { select: { id: true, state: true } },
  workflowRun: true,
} as const;

type NotificationDeliveryModel = Prisma.NotificationDeliveryGetPayload<{ include: typeof deliveryInclude }>;
type DeliveryChannel = NotificationDeliveryModel['notificationChannel'];

const maximumAttempts = 3;
const channelFailed = 'The notification channel failed.';
const subscriptionsExpired = 'All browser push subscriptions of the recipients have expired.';

/**
 * Return the bounded exponential delay before a subsequent delivery attempt.
 *
 * @param attempt - One-based delivery or synchronization attempt number.
 * @returns The capped exponential retry delay in milliseconds.
 */
export function notificationRetryDelayMs(attempt: number): number {
  return Math.min(60_000 * 2 ** Math.max(attempt - 1, 0), 60 * 60_000);
}

/** Sends pending notification deliveries through Apprise or native browser push. */
@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);

  /**
   * Initialize NotificationDeliveryService with its required dependencies.
   *
   * @param prisma - Database client used for persisted application state.
   * @param jobs - Runner that prevents overlapping background jobs and disables them in tests.
   * @param apprise - Adapter sending notifications through the configured Apprise endpoint.
   * @param browserPush - Service managing browser push subscriptions and delivery.
   */
  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobRunnerService,
    private readonly apprise: AppriseNotificationAdapter,
    private readonly browserPush: BrowserPushService,
  ) {}

  /**
   * Retry delivery records whose bounded exponential delay has elapsed.
   *
   * @returns A promise that resolves when the operation completes.
   */
  @Interval(60_000)
  async scheduleRetries(): Promise<void> {
    await this.jobs.run('notification-delivery-retry', () => this.deliverPending());
  }

  /**
   * Attempt every requested due delivery once, sending the deliveries of one digest as a single message.
   *
   * @param deliveryIds - Optional delivery identifiers restricting the pending work to execute.
   * @returns A promise that resolves when the operation completes.
   * @throws Error - When an event delivery lacks its repository, event type, or source work item.
   */
  async deliverPending(deliveryIds?: string[]): Promise<void> {
    const now = new Date();
    const deliveries = await this.prisma.notificationDelivery.findMany({
      include: deliveryInclude,
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      where: {
        status: NotificationDeliveryStatus.PENDING,
        ...(deliveryIds ? { id: { in: deliveryIds } } : {}),
        AND: [
          { OR: [{ dueAt: null }, { dueAt: { lte: now } }] },
          { OR: [{ nextAttemptAt: null }, { nextAttemptAt: { lte: now } }] },
        ],
      },
    });
    const messages = groupBy(deliveries, ({ digestId, id }) => digestId ?? id);
    for (const message of messages.values()) await this.deliver(message);
  }

  /**
   * Attempt one message while preserving successful targets from earlier attempts.
   *
   * @param deliveries - Persisted deliveries of one digest, or a single immediate delivery.
   * @returns A promise that resolves when the operation completes.
   * @throws Error - When an event delivery lacks its repository, event type, or source work item.
   */
  private async deliver(deliveries: NotificationDeliveryModel[]): Promise<void> {
    const channel = deliveries[0]!.notificationChannel;
    if (!channel.enabled) {
      await this.finish(deliveries, false, 1, 'The notification channel is disabled.');
      return;
    }

    const attempts = deliveries.flatMap((delivery) => delivery.attempts);
    const attemptNumber = Math.max(0, ...attempts.map((attempt) => attempt.attempt)) + 1;
    const deliveredSubscriptionIds = new Set(
      attempts.flatMap((attempt) =>
        attempt.deliveredAt && attempt.browserPushSubscriptionId ? [attempt.browserPushSubscriptionId] : [],
      ),
    );
    const channelAlreadyDelivered = attempts.some(
      (attempt) => attempt.deliveredAt && !attempt.browserPushSubscriptionId,
    );
    const error =
      channel.type !== NotificationChannelType.BROWSER_PUSH && channelAlreadyDelivered
        ? null
        : await this.deliverChannel(
            deliveries.map(({ id }) => id),
            channel,
            await this.createContent(deliveries),
            attemptNumber,
            deliveredSubscriptionIds,
            attempts.some(({ deliveredAt }) => deliveredAt),
          );

    await this.finish(deliveries, error === null, attemptNumber, error);
    if (error) this.logger.warn(`Notification delivery ${deliveries.map(({ id }) => id).join(', ')} failed: ${error}`);
  }

  /**
   * Dispatch one message through its configured notification transport.
   *
   * @param deliveryIds - Local identifiers of the deliveries contained in the message.
   * @param channel - Persisted notification destination and required transport configuration.
   * @param payload - Notification content shared across delivery transports.
   * @param attempt - One-based delivery or synchronization attempt number.
   * @param deliveredSubscriptionIds - Device subscriptions already delivered successfully and excluded from retries.
   * @param reachedBefore - Whether an earlier attempt reached a device, even if its subscription was removed since.
   * @returns The sanitized failure, or null when delivery succeeded for all remaining required targets.
   */
  private async deliverChannel(
    deliveryIds: string[],
    channel: DeliveryChannel,
    payload: NotificationContent,
    attempt: number,
    deliveredSubscriptionIds: Set<string>,
    reachedBefore: boolean,
  ): Promise<string | null> {
    if (channel.type !== NotificationChannelType.BROWSER_PUSH)
      return this.deliverApprise(deliveryIds, channel, payload, attempt);
    return this.deliverBrowserPush(deliveryIds, channel, payload, attempt, deliveredSubscriptionIds, reachedBefore);
  }

  /**
   * Send an Apprise notification and persist the successful or failed attempt.
   *
   * @param deliveryIds - Local identifiers of the deliveries contained in the message.
   * @param channel - Persisted notification destination and required transport configuration.
   * @param payload - Notification content shared across delivery transports.
   * @param attempt - One-based delivery or synchronization attempt number.
   * @returns The sanitized failure, or null after the Apprise send and the attempt recording completed.
   */
  private async deliverApprise(
    deliveryIds: string[],
    channel: DeliveryChannel,
    payload: NotificationContent,
    attempt: number,
  ): Promise<string | null> {
    try {
      await this.apprise.send(channel, payload);
      await this.createAttempts(deliveryIds, channel.id, attempt, true);
      return null;
    } catch (error) {
      const message = this.errorMessage(error);
      await this.createAttempts(deliveryIds, channel.id, attempt, false, message);
      return message;
    }
  }

  /**
   * Send browser push notifications to remaining recipients and record per-device outcomes.
   *
   * @param deliveryIds - Local identifiers of the deliveries contained in the message.
   * @param channel - Persisted notification destination and required transport configuration.
   * @param payload - Notification content shared across delivery transports.
   * @param attempt - One-based delivery or synchronization attempt number.
   * @param deliveredSubscriptionIds - Device subscriptions already delivered successfully and excluded from retries.
   * @param reachedBefore - Whether an earlier attempt reached a device, even if its subscription was removed since.
   * @returns The sanitized failure, or null when at least one device was reached and no device or recipient failed.
   */
  private async deliverBrowserPush(
    deliveryIds: string[],
    channel: DeliveryChannel,
    payload: NotificationContent,
    attempt: number,
    deliveredSubscriptionIds: Set<string>,
    reachedBefore: boolean,
  ): Promise<string | null> {
    if (channel.recipients.length === 0) {
      await this.createAttempts(deliveryIds, channel.id, attempt, false, 'Browser push recipients are missing.');
      return channelFailed;
    }
    let delivered = true;
    let reached = reachedBefore;
    let recipientError: string | null = null;
    for (const { user } of channel.recipients) {
      try {
        const results = await this.browserPush.sendToUser(user.id, payload, deliveredSubscriptionIds);
        for (const result of results) {
          if (!result.recordAttempt) continue;
          await this.createAttempts(
            deliveryIds,
            channel.id,
            attempt,
            result.delivered,
            result.error,
            result.subscriptionId,
          );
          if (result.delivered) reached = true;
          else delivered = false;
        }
      } catch (error) {
        recipientError = error instanceof ServiceUnavailableException ? error.message : 'Browser push delivery failed.';
        delivered = false;
      }
    }
    if (delivered && !reached) recipientError = subscriptionsExpired;
    if (recipientError) await this.createAttempts(deliveryIds, channel.id, attempt, false, recipientError);
    if (delivered) return reached ? null : subscriptionsExpired;
    return channelFailed;
  }

  /**
   * Persist one immutable attempt for every delivery of a message with the same sanitized outcome.
   *
   * @param deliveryIds - Local identifiers of the deliveries contained in the message.
   * @param channelId - Local identifier of the notification channel.
   * @param attempt - One-based delivery or synchronization attempt number.
   * @param delivered - Whether the notification reached all required targets.
   * @param error - Failure to classify or sanitized message to persist.
   * @param subscriptionId - Optional browser subscription associated with this attempt.
   * @returns A promise that resolves when the operation completes.
   */
  private async createAttempts(
    deliveryIds: string[],
    channelId: string,
    attempt: number,
    delivered: boolean,
    error: string | null = null,
    subscriptionId?: string,
  ): Promise<void> {
    const deliveredAt = delivered ? new Date() : null;
    await this.prisma.notificationDeliveryAttempt.createMany({
      data: deliveryIds.map((notificationDeliveryId) => ({
        attempt,
        deliveredAt,
        error,
        notificationChannelId: channelId,
        notificationDeliveryId,
        ...(subscriptionId ? { browserPushSubscriptionId: subscriptionId } : {}),
      })),
    });
  }

  /**
   * Mark the deliveries of a message complete, schedule their retry, or record terminal failure.
   *
   * @param deliveries - Persisted deliveries of one digest, or a single immediate delivery.
   * @param delivered - Whether the notification reached all required targets.
   * @param attemptNumber - One-based attempt number used to determine retry exhaustion.
   * @param error - Sanitized final failure message, or null after successful delivery.
   * @returns A promise that resolves when the operation completes.
   */
  private async finish(
    deliveries: NotificationDeliveryModel[],
    delivered: boolean,
    attemptNumber: number,
    error: string | null,
  ): Promise<void> {
    const terminalFailure = deliveries[0]!.kind === NotificationDeliveryKind.TEST || attemptNumber >= maximumAttempts;
    await this.prisma.notificationDelivery.updateMany({
      where: { id: { in: deliveries.map(({ id }) => id) } },
      data: delivered
        ? { finalError: null, nextAttemptAt: null, status: NotificationDeliveryStatus.DELIVERED }
        : terminalFailure
          ? { finalError: error, nextAttemptAt: null, status: NotificationDeliveryStatus.FAILED }
          : {
              finalError: null,
              nextAttemptAt: new Date(Date.now() + notificationRetryDelayMs(attemptNumber)),
              status: NotificationDeliveryStatus.PENDING,
            },
    });
  }

  /**
   * Build the content of one message from its deliveries.
   *
   * @param deliveries - Persisted deliveries of one digest, or a single immediate delivery.
   * @returns A digest for deliveries that share a digest, otherwise the single event.
   * @throws Error - When an event delivery lacks its repository, event type, or source work item.
   */
  private async createContent(deliveries: NotificationDeliveryModel[]): Promise<NotificationContent> {
    const [first] = deliveries;
    if (!first!.digestId) return this.createPayload(first!);
    return {
      events: deliveries.map((delivery) => this.createPayload(delivery)),
      inboxUrl: new URL('/inbox', ENV.PUBLIC_URL).toString(),
      openDecisions: await this.countOpenDecisions(first!.notificationChannelId),
      overviewUrl: ENV.PUBLIC_URL,
    };
  }

  /**
   * Count the entries that wait for a decision in the repositories to which a channel is subscribed.
   *
   * @param notificationChannelId - Local identifier of the notification channel.
   * @returns The number of entries. A subscription without a filter covers every repository.
   */
  private async countOpenDecisions(notificationChannelId: string): Promise<number> {
    const subscriptions = await this.prisma.notificationEventSubscription.findMany({
      select: { repositories: { select: { repositoryId: true } } },
      where: { notificationChannelId },
    });
    const filtered = subscriptions.every(({ repositories }) => repositories.length > 0);
    const repositoryIds = subscriptions.flatMap(({ repositories }) => repositories.map((entry) => entry.repositoryId));
    return this.prisma.workItem.count({
      where: { ...whereWorkItemView('NEEDS_DECISION'), ...(filtered ? { repositoryId: { in: repositoryIds } } : {}) },
    });
  }

  /**
   * Build the transport-neutral payload for a test or persisted notification event.
   *
   * @param delivery - Persisted delivery with its channel, source, and prior attempts.
   * @returns The normalized notification content for the configured transport.
   * @throws Error - When an event delivery lacks its repository, event type, or source work item.
   */
  private createPayload(delivery: NotificationDeliveryModel): NotificationPayload {
    if (delivery.kind === NotificationDeliveryKind.TEST) {
      return {
        eventType: 'TEST',
        occurredAt: delivery.createdAt,
        provider: 'GITHUB',
        repository: 'ezRepo',
        subject: 'ezRepo test notification',
        subjectUrl: '',
      };
    }
    if (!delivery.eventType || !delivery.repository) throw new Error('Notification event context is missing.');
    const update = delivery.packageUpdate
      ? packageUpdateSubject(delivery.packageUpdate)
      : delivery.updateRequest
        ? updateRequestSubject(delivery.updateRequest)
        : undefined;
    const subject = delivery.workflowRun ?? delivery.pullRequest ?? delivery.issue ?? delivery.securityAlert ?? update;
    if (!subject) throw new Error('Notification event subject is missing.');
    const state = delivery.workItem ? ` (${delivery.workItem.state})` : '';
    return {
      eventType: delivery.eventType,
      occurredAt: delivery.workflowRun?.completedAt ?? delivery.createdAt,
      provider: delivery.repository.providerAccount.providerType,
      repository: `${delivery.repository.owner}/${delivery.repository.name}`,
      subject:
        delivery.workflowRun?.workflowName ??
        (delivery.pullRequest ? `#${delivery.pullRequest.number} ${delivery.pullRequest.title}${state}` : undefined) ??
        (delivery.issue ? `#${delivery.issue.number} ${delivery.issue.title}${state}` : undefined) ??
        delivery.securityAlert?.title ??
        update?.title ??
        'Notification event',
      subjectUrl:
        (delivery.workItem ? workItemUrl(delivery.workItem) : undefined) ??
        delivery.workflowRun?.url ??
        delivery.pullRequest?.url ??
        delivery.issue?.url ??
        delivery.securityAlert?.providerUrl ??
        update?.url ??
        '',
    };
  }

  /**
   * Return a notification failure message that does not expose destination credentials.
   *
   * @param error - Caught transport error whose message must be sanitized before persistence.
   * @returns A sanitized notification failure message.
   */
  private errorMessage(error: unknown): string {
    return error instanceof AppriseDeliveryError ? error.message : 'Notification delivery failed.';
  }
}
