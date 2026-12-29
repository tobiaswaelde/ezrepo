import { expect, type Locator, type Page, test } from '@playwright/test';

import { mockWorkspace } from './workspace.fixture';

interface Step {
  advance?: 'button' | 'click';
  fallback?: 'center' | 'skip';
  target?: string;
  text: string;
}

/** Play steps through the shared state of the application, independent of the guides that exist. */
async function play(page: Page, steps: Step[]): Promise<void> {
  await page.evaluate(
    (definition) => {
      const root = document.querySelector('#__nuxt') as unknown as {
        __vue_app__: { $nuxt: { payload: { state: Record<string, unknown> } } };
      };
      root.__vue_app__.$nuxt.payload.state['$sezrepo.guides.active'] = {
        definition: { ...definition, route: location.pathname },
        missing: [],
        step: 0,
      };
    },
    { description: 'test', key: 'test', steps, title: 'test', version: 1 },
  );
}

/** Mark an element as target of a guide. */
async function mark(locator: Locator, name: string): Promise<void> {
  await locator.evaluate((element, value) => element.setAttribute('data-guide', value), name);
}

/** Return the bubble with the given title. */
function getBubble(page: Page, text: string): Locator {
  return page.getByRole('dialog', { name: `guides.steps.${text}.title` });
}

/** Wait until highlight and target have the same position, and check that the bubble leaves the target free. */
async function expectFreeTarget(page: Page, target: Locator): Promise<void> {
  await expect(async () => {
    const [bubble, highlight, element] = await Promise.all(
      [page.locator('[data-guide-bubble]'), page.locator('[data-guide-highlight]'), target].map((locator) =>
        locator.boundingBox(),
      ),
    );
    expect(Math.abs(highlight!.y + highlight!.height / 2 - (element!.y + element!.height / 2))).toBeLessThan(2);
    expect(Math.abs(highlight!.x + highlight!.width / 2 - (element!.x + element!.width / 2))).toBeLessThan(2);
    const isBeside =
      bubble!.x >= element!.x + element!.width ||
      bubble!.x + bubble!.width <= element!.x ||
      bubble!.y >= element!.y + element!.height ||
      bubble!.y + bubble!.height <= element!.y;
    expect(isBeside).toBe(true);
    const viewport = page.viewportSize()!;
    expect(bubble!.x).toBeGreaterThanOrEqual(0);
    expect(bubble!.y).toBeGreaterThanOrEqual(0);
    expect(bubble!.x + bubble!.width).toBeLessThanOrEqual(viewport.width);
    expect(bubble!.y + bubble!.height).toBeLessThanOrEqual(viewport.height + 1);
  }).toPass({ timeout: 5_000 });
}

const dialogSteps: Step[] = [
  { advance: 'click', target: 'repository-add', text: 'open' },
  { target: 'repository-dialog', text: 'dialog' },
];

test.beforeEach(async ({ page }) => {
  await mockWorkspace(page);
  await page.route('**/api/v1/provider-accounts?**', (route) =>
    route.fulfill({
      json: {
        items: [{ displayName: 'Main', enabled: true, id: 'provider-1', providerType: 'GITHUB' }],
        meta: { itemCount: 1, pageCount: 1 },
      },
    }),
  );
  await page.route('**/api/v1/provider-accounts/provider-1/repositories', (route) => route.fulfill({ json: [] }));
});

test('keeps the target and the bubble usable inside a dialog', async ({ page }) => {
  await page.goto('/repositories');
  const add = page.locator('[data-guide="repository-add"]');
  await expect(add).toBeVisible();
  await play(page, dialogSteps);

  const opening = getBubble(page, 'open');
  await expect(opening).toBeFocused();
  await expect(opening).toHaveAccessibleDescription(/Select the highlighted element/u);
  await expect(opening.getByRole('button', { name: 'Next' })).toHaveCount(0);
  await expectFreeTarget(page, add);

  await add.click();
  const dialog = page.getByRole('dialog', { name: 'Add repositories' });
  const bubble = getBubble(page, 'dialog');
  await expect(bubble).toBeFocused();
  await expectFreeTarget(page, dialog);

  await dialog.getByText('Select a provider account').click();
  await page.getByRole('option', { name: /Main/u }).click();
  await expect(dialog.getByRole('button', { name: 'Next' })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Next' }).click();
  await expect(dialog.getByText('No repositories from this provider')).toBeVisible();

  // A click on the dimmed page neither closes the dialog nor ends the guide.
  await page.mouse.click(20, 500);
  await expect(dialog).toBeVisible();
  await expect(bubble).toBeVisible();

  // Tab reaches the bubble and the dialog, and stays there.
  await bubble.focus();
  const visited = new Set<string>();
  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    visited.add(
      await page.evaluate(() => {
        const element = document.activeElement!;
        if (element.closest('[data-guide-bubble]')) return 'bubble';
        return element.closest('[data-guide="repository-dialog"]') ? 'dialog' : 'outside';
      }),
    );
  }
  expect([...visited].sort()).toEqual(['bubble', 'dialog']);

  // Escape first ends the guide, then closes the dialog. A visible tooltip would close before both.
  await expect(page.locator('[data-slot="content"][data-state="delayed-open"], [role="tooltip"]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(bubble).toHaveCount(0);
  await expect(page.locator('[data-guide-spotlight]')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await expect.poll(() => dialog.evaluate((element) => element.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
});

test('blocks the dimmed page, returns the focus, and goes back', async ({ page }) => {
  await page.goto('/repositories');
  const search = page.getByRole('button', { name: 'Search', exact: true });
  await search.focus();
  await play(page, [{ text: 'welcome' }, { target: 'repository-add', text: 'add' }]);
  const welcome = getBubble(page, 'welcome');
  await expect(welcome).toBeFocused();
  await expect(welcome).toContainText('1 of 2');
  await expect(page.locator('[data-guide-highlight]')).toHaveCount(0);
  await page.mouse.click(20, 500);
  await expect(page).toHaveURL(/\/repositories$/u);

  await welcome.getByRole('button', { name: 'Next' }).click();
  const second = getBubble(page, 'add');
  await expect(second).toContainText('2 of 2');
  await second.getByRole('button', { name: 'Back' }).click();
  await expect(welcome).toBeFocused();
  await welcome.getByRole('button', { name: 'Next' }).click();
  await second.getByRole('button', { name: 'Finish' }).click();
  await expect(second).toHaveCount(0);
  await expect(search).toBeFocused();
});

test('scrolls to a target outside the view', async ({ page }) => {
  await page.setViewportSize({ height: 500, width: 1280 });
  await page.goto('/admin/settings/system');
  const save = page.locator('[data-page-content] button[type="submit"]').last();
  await expect(save).toBeVisible();
  await expect(save).not.toBeInViewport();
  await mark(save, 'test-target');
  await play(page, [{ target: 'test-target', text: 'save' }]);
  await expect(getBubble(page, 'save')).toBeVisible();
  await expect(save).toBeInViewport({ ratio: 1 });
  await expectFreeTarget(page, save);
});

test('uses the fallback for a missing target', async ({ page }) => {
  await page.goto('/repositories');
  await expect(page.locator('[data-guide="repository-add"]')).toBeVisible();
  await play(page, [
    { target: 'missing', text: 'center' },
    { fallback: 'skip', target: 'missing', text: 'left-out' },
    { target: 'repository-add', text: 'add' },
  ]);
  const centered = getBubble(page, 'center');
  await expect(centered).toBeVisible();
  await expect(page.locator('[data-guide-highlight]')).toHaveCount(0);
  await centered.getByRole('button', { name: 'Next' }).click();
  await expect(getBubble(page, 'add')).toContainText('2 of 2');
  await expect(getBubble(page, 'left-out')).toHaveCount(0);

  // Escape also ends the guide while it looks for a target.
  await page.keyboard.press('Escape');
  await play(page, [{ target: 'missing', text: 'center' }]);
  await page.waitForTimeout(300);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(3_200);
  await expect(page.locator('[data-guide-bubble]')).toHaveCount(0);
});

test('changes without movement for reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/repositories');
  await mark(page.getByRole('button', { name: 'Search', exact: true }), 'search');
  await play(page, [
    { target: 'search', text: 'search' },
    { target: 'repository-add', text: 'add' },
  ]);
  await expect(getBubble(page, 'search')).toBeVisible();
  const positions = await page.evaluate(async () => {
    const seen = new Set<string>();
    [...document.querySelectorAll<HTMLElement>('[data-guide-bubble] button')].at(-1)!.click();
    for (let index = 0; index < 20; index += 1) {
      await new Promise(requestAnimationFrame);
      seen.add((document.querySelector('[data-guide-highlight]') as HTMLElement | null)?.style.left ?? 'none');
    }
    return [...seen];
  });
  expect(positions.length).toBeLessThanOrEqual(2);
  expect(await page.locator('[data-guide-bubble]').evaluate((element) => getComputedStyle(element).animationName)).toBe(
    'none',
  );
});

test('shows a sheet that leaves the target free at 360 pixels', async ({ page }) => {
  await page.setViewportSize({ height: 740, width: 360 });
  await page.goto('/admin/settings/system');
  const save = page.locator('[data-page-content] button[type="submit"]').last();
  await expect(save).toBeVisible();
  await mark(save, 'test-target');
  await play(page, [{ target: 'test-target', text: 'save' }]);
  const sheet = page.locator('[data-guide-bubble="bottom"]');
  await expect(sheet).toBeVisible();
  await expect.poll(async () => (await sheet.boundingBox())!.width).toBe(360);
  await expectFreeTarget(page, save);
  await page.keyboard.press('Escape');

  await page.goto('/repositories');
  await expect(page.locator('[data-guide="repository-add"]')).toBeVisible();
  await play(page, dialogSteps);
  await page.locator('[data-guide="repository-add"]').click();
  const dialog = page.getByRole('dialog', { name: 'Add repositories' });
  await expectFreeTarget(page, dialog);
  await expect(dialog.getByRole('button', { name: 'Next' })).toBeInViewport({ ratio: 1 });
});
