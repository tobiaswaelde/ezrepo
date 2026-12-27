import {
  formatNotificationMessage,
  formatNotificationTitle,
  type NotificationPayload,
} from './notification-channel-adapter.js';

const event = (repository: string, number: number, subject = `#${number} Issue`): NotificationPayload => ({
  eventType: 'ISSUE_OPENED',
  occurredAt: new Date('2026-12-27T10:00:00.000Z'),
  provider: 'GITHUB',
  repository,
  subject,
  subjectUrl: `https://example.test/${repository}/issues/${number}`,
});
const overviewUrl = 'https://ezrepo.example.test';

describe('notification digest formatting', () => {
  it('groups events by repository and links every event', () => {
    const payload = { events: [event('owner/a', 1), event('owner/b', 2), event('owner/a', 3)], overviewUrl };

    expect(formatNotificationTitle(payload)).toBe('ezRepo digest: 3 events');
    expect(formatNotificationMessage(payload)).toBe(
      [
        'owner/a (GITHUB)',
        '- ISSUE_OPENED: #1 Issue',
        '  https://example.test/owner/a/issues/1',
        '- ISSUE_OPENED: #3 Issue',
        '  https://example.test/owner/a/issues/3',
        '',
        'owner/b (GITHUB)',
        '- ISSUE_OPENED: #2 Issue',
        '  https://example.test/owner/b/issues/2',
      ].join('\n'),
    );
  });

  it('shortens long digests and links to the remaining events', () => {
    const events = Array.from({ length: 60 }, (_, index) => event('owner/a', index + 1, 'x'.repeat(500)));
    const message = formatNotificationMessage({ events, overviewUrl });
    const included = message.split('\n').filter((line) => line.startsWith('- ')).length;

    expect(message.length).toBeLessThan(2_000);
    expect(included).toBeGreaterThan(0);
    expect(message).toContain(`${60 - included} more in ezRepo: ${overviewUrl}`);
  });

  it('uses the singular title and still links to ezRepo when no event fits', () => {
    const payload = { events: [event(`owner/${'a'.repeat(2_000)}`, 1)], overviewUrl };

    expect(formatNotificationTitle(payload)).toBe('ezRepo digest: 1 event');
    expect(formatNotificationMessage(payload)).toBe(`1 more in ezRepo: ${overviewUrl}`);
  });
});
