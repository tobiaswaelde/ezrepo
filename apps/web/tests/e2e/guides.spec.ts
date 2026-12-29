import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, type Page, test } from '@playwright/test';

import { pageGuides } from '../../app/guides/index';
import type { GuideDefinition } from '../../app/guides/types';
import { getAccessibleGuides, getGuidePath } from '../../app/util/guides';
import { mockEntries } from './guides.fixture';
import { mockWorkspace } from './workspace.fixture';

interface Text {
  description: string;
  title: string;
}

const messages = JSON.parse(readFileSync(join(__dirname, '../../i18n/locales/en.json'), 'utf8')) as {
  guides: { steps: Record<string, Record<string, Text>> };
};
const entryIds: Record<string, string> = { 'repository-details': 'repository-1', 'update-request': 'request-1' };
const wide = { height: 900, width: 1440 };
const narrow = { height: 740, width: 360 };

/** Situations that together show every step, with each role, with and without entries, on a screen and a phone. */
const situations = [
  { hasEntries: true, role: 'SYSTEM_ADMIN', viewport: wide },
  { hasEntries: true, role: 'SYSTEM_ADMIN', viewport: narrow },
  { hasEntries: true, role: 'MANAGER', viewport: wide },
  { hasEntries: false, role: 'MANAGER', viewport: narrow },
  { hasEntries: true, role: 'VIEWER', viewport: narrow },
  { hasEntries: false, role: 'VIEWER', viewport: wide },
] as const;

/** Return the English texts of a step. */
function getText(key: string): Text {
  const [area, name] = key.split('.');
  const text = messages.guides.steps[area!]?.[name!];
  if (!text) throw new Error(`The text of the step ${key} is missing.`);
  return text;
}

/** Play a guide on its page through the shared state of the application. */
async function play(page: Page, definition: GuideDefinition): Promise<void> {
  await page.evaluate((value) => {
    const root = document.querySelector('#__nuxt') as unknown as {
      __vue_app__: { $nuxt: { payload: { state: Record<string, unknown> } } };
    };
    root.__vue_app__.$nuxt.payload.state['$sezrepo.guides.active'] = { definition: value, missing: [], step: 0 };
  }, definition);
  await expect(page.locator('[data-guide-bubble]')).toBeVisible();
}

/** Check that the highlight is on the screen and that the bubble does not cover it. */
async function expectFreeHighlight(page: Page): Promise<void> {
  await expect(async () => {
    const { bubble, highlight, navigationTop, viewport } = await page.evaluate(() => {
      const read = (selector: string) => {
        const { bottom, left, right, top } = document.querySelector(selector)!.getBoundingClientRect();
        return { bottom, left, right, top };
      };
      return {
        bubble: read('[data-guide-bubble]'),
        highlight: read('[data-guide-highlight]'),
        navigationTop: read('[data-guide="user-menu"]').top,
        viewport: { height: window.innerHeight, width: window.innerWidth },
      };
    });
    expect(highlight.bottom - highlight.top).toBeGreaterThan(10);
    expect(highlight.right - highlight.left).toBeGreaterThan(10);
    expect(
      bubble.left >= highlight.right - 1 ||
        bubble.right <= highlight.left + 1 ||
        bubble.top >= highlight.bottom - 1 ||
        bubble.bottom <= highlight.top + 1,
      `${JSON.stringify(bubble)} covers ${JSON.stringify(highlight)}`,
    ).toBe(true);
    expect(navigationTop, 'The guide moved the whole layout.').toBeGreaterThanOrEqual(0);
    expect(bubble.top).toBeGreaterThanOrEqual(-1);
    expect(bubble.left).toBeGreaterThanOrEqual(-1);
    expect(bubble.bottom).toBeLessThanOrEqual(viewport.height + 1);
    expect(bubble.right).toBeLessThanOrEqual(viewport.width + 1);
  }).toPass({ intervals: [50, 100, 200], timeout: 3_000 });
}

/** Play a guide to its end and return the texts of the steps that it showed. */
async function playToEnd(page: Page, guide: GuideDefinition): Promise<string[]> {
  const shown: string[] = [];
  const bubble = page.locator('[data-guide-bubble]');
  for (const step of guide.steps) {
    const { description, title } = getText(step.text);
    // A step without its target is left out only after a delay, so wait for this or any later step, or for the end.
    await expect(bubble.or(page.locator('html:not(:has([data-guide-spotlight]))'))).toBeVisible({ timeout: 8_000 });
    const label = (await bubble.count()) ? await bubble.getAttribute('aria-label') : null;
    if (label !== title) {
      expect(step.fallback, `The step ${step.text} has no target.`).toBe('skip');
      continue;
    }
    await expect(bubble).toContainText(description);
    if (step.target) await expectFreeHighlight(page);
    shown.push(step.text);
    await bubble.getByRole('button', { name: /^(?:Next|Finish)$/u }).click();
    await expect(page.getByRole('dialog', { exact: true, name: title })).toHaveCount(0);
  }
  await expect(bubble).toHaveCount(0);
  await expect.poll(() => page.locator('[data-guide-spotlight]').count()).toBe(0);
  return shown;
}

test('every entry of the navigation and the settings has a guide', async ({ page }) => {
  await mockWorkspace(page, { role: 'SYSTEM_ADMIN' });
  await page.goto('/admin/settings');
  const links = page.locator('[data-guide="navigation"] a[href^="/"], [data-guide="settings-tabs"] a[href^="/"]');
  await expect(links.filter({ hasText: 'Runners' })).toBeVisible();
  const paths = await links.evaluateAll((elements) => elements.map((element) => element.getAttribute('href')!));
  expect(paths.length).toBeGreaterThan(15);
  const routes = pageGuides.map(({ route }) => getGuidePath({ route }));
  expect([...new Set(paths)].filter((path) => !routes.includes(path))).toEqual([]);
});

for (const { key, steps } of pageGuides) {
  test(`plays the guide ${key} for every role`, async ({ context }) => {
    test.setTimeout(90_000);
    const shown: string[] = [];
    for (const { hasEntries, role, viewport } of situations) {
      const guide = getAccessibleGuides(pageGuides, role).find((candidate) => candidate.key === key);
      if (!guide) continue;
      await test.step(`${role} at ${viewport.width} pixels, ${hasEntries ? 'with' : 'without'} entries`, async () => {
        const page = await context.newPage();
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.setViewportSize(viewport);
        await mockWorkspace(page, { role });
        if (hasEntries) await mockEntries(page);
        const path = getGuidePath(guide, entryIds[key]);
        await page.goto(path);
        await expect(page.locator('[data-page-content]')).toBeVisible();
        await expect(page.locator('[data-page-content] [aria-busy="true"]')).toHaveCount(0);
        await play(page, guide);
        shown.push(...(await playToEnd(page, guide)));
        expect(new URL(page.url()).pathname.startsWith(path)).toBe(true);
        await page.close();
      });
    }
    // A target that never exists would otherwise stay unnoticed, because its step can be left out.
    expect([...new Set(shown)].sort()).toEqual(steps.map(({ text }) => text).sort());
  });
}
