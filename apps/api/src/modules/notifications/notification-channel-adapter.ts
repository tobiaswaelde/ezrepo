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
  /** Link to the entries that wait for a decision. */
  inboxUrl: string;
  /** Entries that wait for a decision in the repositories of the channel. */
  openDecisions: number;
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

type CountedEvent = Exclude<NotificationPayload['eventType'], 'TEST'>;

const newEvents: Array<[label: string, events: CountedEvent[]]> = [
  ['Issues', ['ISSUE_OPENED', 'ISSUE_REOPENED']],
  ['Pull requests', ['PULL_REQUEST_OPENED', 'PULL_REQUEST_REOPENED']],
  ['Alerts', ['DEPENDENCY_ALERT_OPENED', 'CODE_ALERT_OPENED', 'SECRET_ALERT_OPENED']],
  ['Package updates', ['PACKAGE_UPDATE_AVAILABLE']],
];
const completedEvents: typeof newEvents = [
  ['Issues', ['ISSUE_CLOSED']],
  ['Pull requests', ['PULL_REQUEST_CLOSED', 'PULL_REQUEST_MERGED']],
  ['Alerts', ['DEPENDENCY_ALERT_RESOLVED', 'CODE_ALERT_RESOLVED', 'SECRET_ALERT_RESOLVED']],
  ['Package updates', ['UPDATE_COMPLETED']],
];

/**
 * Count events per type of entry.
 *
 * @param events - Events of the digest.
 * @param types - Types of entries with the events that belong to them.
 * @returns The types that occurred with their counts, for example "Issues 2, Alerts 1".
 */
function formatCounts(events: NotificationPayload[], types: typeof newEvents): string {
  return types
    .map(([label, eventTypes]) => {
      const count = events.filter(({ eventType }) => eventTypes.some((type) => type === eventType)).length;
      return count > 0 ? `${label} ${count}` : '';
    })
    .filter(Boolean)
    .join(', ');
}

/**
 * Summarize what is new, completed, and waiting for a decision. Lines without entries are left out.
 *
 * @param payload - Events of the digest and the number of open decisions.
 * @returns The lines at the beginning of the digest, or an empty text.
 */
function formatSummary(payload: NotificationDigestPayload): string {
  const { events, inboxUrl, openDecisions } = payload;
  const created = formatCounts(events, newEvents);
  const completed = formatCounts(events, completedEvents);
  return [
    created && `New: ${created}`,
    completed && `Completed: ${completed}`,
    openDecisions > 0 && `Waiting for a decision: ${openDecisions}\n  ${inboxUrl}`,
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Render a digest grouped by repository and shorten it to the limit of every transport.
 *
 * @param payload - Digest events in chronological order, open decisions, and links.
 * @returns The plain-text digest body.
 */
function formatDigest(payload: NotificationDigestPayload): string {
  const eventsByRepository = groupBy(payload.events, ({ provider, repository }) => `${repository} (${provider})`);
  let body = formatSummary(payload);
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
