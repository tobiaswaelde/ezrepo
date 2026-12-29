import { describe, expect, it } from 'vitest';

import { formatRelativeTime } from './relative-time';

describe('formatRelativeTime', () => {
  const now = Date.parse('2026-12-29T12:00:00.000Z');

  it.each([
    ['2026-12-29T11:59:30.000Z', 'now'],
    ['2026-12-29T12:00:30.000Z', 'now'],
    ['2026-12-29T11:48:00.000Z', '12 min. ago'],
    ['2026-12-29T09:59:00.000Z', '2 hr. ago'],
    ['2026-12-28T11:00:00.000Z', 'yesterday'],
    ['2026-10-01T12:00:00.000Z', '2 mo. ago'],
    ['2024-12-01T12:00:00.000Z', '2 yr. ago'],
  ])('describes %s as %s', (timestamp, expected) => {
    expect(formatRelativeTime(timestamp, 'en', now)).toBe(expected);
  });
});
