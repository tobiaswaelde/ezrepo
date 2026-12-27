import type { SecurityAlertSeverity } from '../../generated/prisma/client.js';
import { isUrgent, nextDigestAt, scheduleNotification } from './notification-schedule.js';

const local = (day: number, hour: number, minute = 0, second = 0) => new Date(2026, 11, day, hour, minute, second);

describe('notification schedule', () => {
  it.each([
    [local(27, 10, 0, 1), local(27, 11)],
    [local(27, 10, 59, 59), local(27, 11)],
    [local(27, 11), local(27, 12)],
    [local(27, 23, 30), local(28, 0)],
  ])('schedules the hourly digest after %s', (now, expected) => {
    expect(nextDigestAt('HOURLY', now)).toEqual(expected);
  });

  it.each([
    [local(27, 7, 59, 59), local(27, 8)],
    [local(27, 8), local(28, 8)],
    [local(27, 20), local(28, 8)],
  ])('schedules the daily digest after %s', (now, expected) => {
    expect(nextDigestAt('DAILY', now)).toEqual(expected);
  });

  it.each<[SecurityAlertSeverity, boolean]>([
    ['CRITICAL', true],
    ['HIGH', true],
    ['MEDIUM', false],
    ['LOW', false],
    ['INFO', false],
    ['UNKNOWN', false],
  ])('treats an opened %s alert as urgent: %s', (severity, expected) => {
    expect(isUrgent('DEPENDENCY_ALERT_OPENED', severity, 'HIGH')).toBe(expected);
  });

  it('treats unrated exposed secrets as high severity', () => {
    expect(isUrgent('SECRET_ALERT_OPENED', 'UNKNOWN', 'HIGH')).toBe(true);
    expect(isUrgent('SECRET_ALERT_OPENED', 'UNKNOWN', 'CRITICAL')).toBe(false);
  });

  it('never treats resolved alerts, other events, or a disabled threshold as urgent', () => {
    expect(isUrgent('DEPENDENCY_ALERT_RESOLVED', 'CRITICAL', 'HIGH')).toBe(false);
    expect(isUrgent('ISSUE_OPENED', undefined, 'HIGH')).toBe(false);
    expect(isUrgent('DEPENDENCY_ALERT_OPENED', 'CRITICAL', null)).toBe(false);
  });

  it('shares one digest per channel and due time and keeps urgent events outside of it', () => {
    const channel = { deliveryMode: 'HOURLY', id: 'channel-a', urgentSeverity: 'HIGH' } as const;
    const first = scheduleNotification(channel, 'ISSUE_OPENED', undefined, local(27, 10, 5));
    const second = scheduleNotification(channel, 'DEPENDENCY_ALERT_OPENED', 'LOW', local(27, 10, 50));
    const nextHour = scheduleNotification(channel, 'ISSUE_OPENED', undefined, local(27, 11, 5));
    const otherChannel = scheduleNotification(
      { ...channel, id: 'channel-b' },
      'ISSUE_OPENED',
      undefined,
      local(27, 10),
    );

    expect(first.dueAt).toEqual(local(27, 11));
    expect(first.digestId).toMatch(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
    expect(second).toEqual(first);
    expect(nextHour.digestId).not.toBe(first.digestId);
    expect(otherChannel.digestId).not.toBe(first.digestId);
    expect(scheduleNotification(channel, 'CODE_ALERT_OPENED', 'CRITICAL', local(27, 10))).toEqual({
      digestId: null,
      dueAt: null,
    });
  });
});
