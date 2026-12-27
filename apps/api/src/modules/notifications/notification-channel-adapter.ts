import type { NotificationChannel, NotificationEventType, ProviderType } from '../../generated/prisma/client.js';
import { groupBy } from './group-by.js';

/** Provider and workflow context included in every outbound notification. */
export interface NotificationPayload {
  eventType: NotificationEventType | 'TEST';
  occurredAt: Date;
  provider: ProviderType;
  repository: string;
  subject: string;
  subjectUrl: string;
}

/** Several events of one channel that are sent as a single message. */
export interface NotificationDigestPayload {
  events: NotificationPayload[];
  overviewUrl: string;
}

export type NotificationContent = NotificationPayload | NotificationDigestPayload;

/** Longest digest body that every guided transport accepts; Discord has the lowest limit with 2,000 characters. */
const maximumDigestLength = 1_800;
const maximumSubjectLength = 120;

/** A read-only configured Apprise notification destination. */
export interface NotificationChannelAdapter {
  /**
   * Send one event or digest through its configured channel.
   *
   * @param channel - Persisted notification destination and required transport configuration.
   * @param payload - Notification content shared across delivery transports.
   * @returns A promise that resolves when the operation completes.
   */
  send(channel: NotificationChannel, payload: NotificationContent): Promise<void>;
}

/**
 * Return the title shared by every notification transport.
 *
 * @param payload - Notification content shared across delivery transports.
 * @returns The event title, or the number of events in a digest.
 */
export function formatNotificationTitle(payload: NotificationContent): string {
  if (!('events' in payload)) return `${payload.eventType}: ${payload.subject}`;
  return `ezRepo digest: ${payload.events.length} ${payload.events.length === 1 ? 'event' : 'events'}`;
}

/**
 * Render a digest grouped by repository and shorten it to the limit of every transport.
 *
 * @param payload - Digest events in chronological order and the link to all events.
 * @returns The plain-text digest body.
 */
function formatDigest(payload: NotificationDigestPayload): string {
  const eventsByRepository = groupBy(payload.events, ({ provider, repository }) => `${repository} (${provider})`);
  let body = '';
  let included = 0;
  for (const [repository, events] of eventsByRepository) {
    let heading = `${body ? '\n\n' : ''}${repository}`;
    for (const { eventType, subject, subjectUrl } of events) {
      const title =
        subject.length > maximumSubjectLength ? `${subject.slice(0, maximumSubjectLength - 1).trimEnd()}…` : subject;
      const entry = `${heading}\n- ${eventType}: ${title}${subjectUrl ? `\n  ${subjectUrl}` : ''}`;
      if (body.length + entry.length > maximumDigestLength) continue;
      body += entry;
      heading = '';
      included += 1;
    }
  }
  const omitted = payload.events.length - included;
  return omitted === 0 ? body : `${body}${body ? '\n\n' : ''}${omitted} more in ezRepo: ${payload.overviewUrl}`;
}

/**
 * Render the stable human-readable body shared by every notification transport.
 *
 * @param payload - Notification content shared across delivery transports.
 * @returns The plain-text notification body sent to Apprise.
 */
export function formatNotificationMessage(payload: NotificationContent): string {
  if ('events' in payload) return formatDigest(payload);
  return [
    `Provider: ${payload.provider}`,
    `Repository: ${payload.repository}`,
    `Event: ${payload.eventType}`,
    `Subject: ${payload.subject}`,
    `Occurred: ${payload.occurredAt.toISOString()}`,
    `Link: ${payload.subjectUrl}`,
  ].join('\n');
}
