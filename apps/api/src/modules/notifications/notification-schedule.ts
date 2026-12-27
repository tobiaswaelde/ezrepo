import { createHash } from 'node:crypto';

import type {
  NotificationChannel,
  NotificationDeliveryMode,
  NotificationEventType,
  SecurityAlertSeverity,
} from '../../generated/prisma/client.js';

const dailyDigestHour = 8;

const severityRank: Record<SecurityAlertSeverity, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  INFO: 1,
  UNKNOWN: 0,
};

/** Channel settings and identity that decide when a delivery is sent. */
export type NotificationScheduleChannel = Pick<NotificationChannel, 'deliveryMode' | 'id' | 'urgentSeverity'>;

/** Persisted schedule of one delivery; both values are null for immediate delivery. */
export interface NotificationSchedule {
  digestId: string | null;
  dueAt: Date | null;
}

/**
 * Return the next digest time strictly after the supplied time.
 *
 * Hourly digests are due at the full hour and daily digests at 08:00 in the server time zone.
 *
 * @param mode - Digest frequency configured for the channel.
 * @param now - Time at which the event is queued.
 * @returns The next digest time.
 */
export function nextDigestAt(mode: Exclude<NotificationDeliveryMode, 'IMMEDIATE'>, now: Date): Date {
  const dueAt = new Date(now);
  if (mode === 'HOURLY') {
    dueAt.setMinutes(60, 0, 0);
    return dueAt;
  }
  dueAt.setHours(dailyDigestHour, 0, 0, 0);
  if (dueAt <= now) dueAt.setDate(dueAt.getDate() + 1);
  return dueAt;
}

/**
 * Decide whether an opened security alert bypasses the digest of a channel.
 *
 * Providers do not rate exposed secrets, so unrated secret alerts count as high severity.
 *
 * @param eventType - Domain event to deliver.
 * @param severity - Security-alert severity, or undefined for other events.
 * @param urgentSeverity - Lowest severity that bypasses the digest, or null when disabled.
 * @returns Whether the event must be delivered immediately.
 */
export function isUrgent(
  eventType: NotificationEventType,
  severity: SecurityAlertSeverity | undefined,
  urgentSeverity: SecurityAlertSeverity | null,
): boolean {
  if (!severity || !urgentSeverity || !eventType.endsWith('_ALERT_OPENED')) return false;
  const effectiveSeverity = eventType === 'SECRET_ALERT_OPENED' && severity === 'UNKNOWN' ? 'HIGH' : severity;
  return severityRank[effectiveSeverity] >= severityRank[urgentSeverity];
}

/**
 * Schedule one event for a channel.
 *
 * The digest identifier depends only on the channel and due time. Deliveries queued by different synchronizations or
 * API instances therefore join the same digest.
 *
 * @param channel - Delivery settings and identity of the matching channel.
 * @param eventType - Domain event to deliver.
 * @param severity - Security-alert severity, or undefined for other events.
 * @param now - Time at which the event is queued.
 * @returns The due time and shared digest identifier, or null values for immediate delivery.
 */
export function scheduleNotification(
  channel: NotificationScheduleChannel,
  eventType: NotificationEventType,
  severity: SecurityAlertSeverity | undefined,
  now: Date,
): NotificationSchedule {
  if (channel.deliveryMode === 'IMMEDIATE' || isUrgent(eventType, severity, channel.urgentSeverity))
    return { digestId: null, dueAt: null };
  const dueAt = nextDigestAt(channel.deliveryMode, now);
  const hash = createHash('sha256').update(`${channel.id}:${dueAt.toISOString()}`).digest('hex');
  const digestId = [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20, 32)];
  return { digestId: digestId.join('-'), dueAt };
}
