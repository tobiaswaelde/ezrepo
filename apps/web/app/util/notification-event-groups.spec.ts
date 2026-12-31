import { describe, expect, it } from 'vitest';

import { notificationEventGroups, notificationEventTypes } from './notification-event-groups';

describe('notification event groups', () => {
  it('assigns every event to one group in display order', () => {
    expect(notificationEventGroups.map(({ events, key }) => [key, events.length])).toEqual([
      ['WORKFLOW_RUNS', 3],
      ['PULL_REQUESTS', 4],
      ['ISSUES', 3],
      ['SECURITY_ALERTS', 6],
      ['PACKAGE_UPDATES', 3],
      ['INBOX', 2],
    ]);
    expect(notificationEventGroups.flatMap(({ events }) => events)).toEqual(notificationEventTypes);
  });
});
