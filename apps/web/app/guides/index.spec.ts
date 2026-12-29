import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { canUseGuide, guideAccess } from '../../../api/src/modules/guides/guide-keys';
import { getAccessibleGuides, needsEntry } from '../util/guides';
import { guides, pageGuides } from './index';

const locales = join(import.meta.dirname, '../../i18n/locales');

/** Read a text by its key, for example `guides.steps.table.tools.title`. */
function getText(messages: unknown, key: string): unknown {
  return key.split('.').reduce((value, part) => (value as Record<string, unknown> | undefined)?.[part], messages);
}

describe('page guides', () => {
  it('have unique keys and at most five steps', () => {
    expect(new Set(pageGuides.map(({ key }) => key)).size).toBe(pageGuides.length);
    for (const { key, steps } of pageGuides) {
      expect(steps.length, key).toBeGreaterThan(0);
      expect(steps.length, key).toBeLessThanOrEqual(5);
    }
  });

  it('exist for every key that the API stores', () => {
    expect(guides.map(({ key }) => key).sort()).toEqual(Object.keys(guideAccess).sort());
  });

  it('link to the documentation in all settings', () => {
    const settings = pageGuides.filter(({ key }) => key.startsWith('settings'));
    expect(settings).toHaveLength(6);
    for (const { key, steps } of settings) {
      expect(
        steps.some(({ docs }) => docs),
        key,
      ).toBe(true);
    }
  });

  it.each(['VIEWER', 'MANAGER', 'SYSTEM_ADMIN'] as const)('give a %s the guides that the API stores', (role) => {
    const accessible = getAccessibleGuides(guides, role).map(({ key }) => key);
    expect(accessible).toEqual(guides.map(({ key }) => key).filter((key) => canUseGuide(role, key)));
  });

  it.each(readdirSync(locales))('have all their texts in %s', (file) => {
    const messages: unknown = JSON.parse(readFileSync(join(locales, file), 'utf8'));
    const keys = guides.flatMap(({ description, key, steps, title, ...guide }) => [
      title,
      description,
      ...(needsEntry(guide) ? [`guides.help.needsEntry.${key}`] : []),
      ...steps.flatMap(({ lastStepLabel, links, nextLabel, problems, text }) => [
        `guides.steps.${text}.title`,
        `guides.steps.${text}.description`,
        ...[lastStepLabel, nextLabel, problems, ...(links ?? []).map(({ label }) => label)].filter(
          (label) => label !== undefined,
        ),
      ]),
    ]);
    expect(keys.filter((key) => typeof getText(messages, key) !== 'string')).toEqual([]);
  });
});
