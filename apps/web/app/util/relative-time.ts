const units: Array<{ seconds: number; unit: Intl.RelativeTimeFormatUnit }> = [
  { seconds: 365 * 24 * 60 * 60, unit: 'year' },
  { seconds: 30 * 24 * 60 * 60, unit: 'month' },
  { seconds: 24 * 60 * 60, unit: 'day' },
  { seconds: 60 * 60, unit: 'hour' },
  { seconds: 60, unit: 'minute' },
];

/** Describe the age of a timestamp in the largest full unit, for example "2 hr. ago". */
export function formatRelativeTime(timestamp: string, locale: string, now = Date.now()): string {
  const seconds = Math.max(0, Math.floor((now - Date.parse(timestamp)) / 1_000));
  const { seconds: size, unit } = units.find((candidate) => seconds >= candidate.seconds) ?? {
    seconds: 1,
    unit: 'second',
  };
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' });
  return unit === 'second' ? format.format(0, unit) : format.format(-Math.floor(seconds / size), unit);
}
