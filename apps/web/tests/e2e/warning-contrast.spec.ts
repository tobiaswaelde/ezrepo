import { expect, test, type Page } from '@playwright/test';

import { createItem, mockInbox } from './inbox.fixture';
import { mockTable } from './tables.fixture';
import { mockWorkspace, repository } from './workspace.fixture';

/** Contrast of one visible text or icon in the warning color. */
interface WarningContrast {
  isIcon: boolean;
  ratio: number;
  text: string;
}

/** Measure all texts and icons that a class of the warning color applies to, on the background that they cover. */
async function measureWarnings(page: Page): Promise<WarningContrast[]> {
  return page.evaluate(() => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;

    /** Paint a color over the current one, which also resolves transparency and color spaces. */
    function paint(color: string, opacity = 1): number {
      context.globalAlpha = opacity;
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [red, green, blue] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    }

    function measure(element: Element): number {
      const ancestors: Element[] = [];
      for (let current: Element | null = element; current; current = current.parentElement) ancestors.unshift(current);
      const isIcon = element.matches('.iconify');
      let background = paint('white');
      for (const ancestor of isIcon ? ancestors.slice(0, -1) : ancestors)
        background = paint(getComputedStyle(ancestor).backgroundColor);
      const opacity = ancestors.reduce((value, ancestor) => value * Number(getComputedStyle(ancestor).opacity), 1);
      const foreground = paint(getComputedStyle(element).color, opacity);
      return (Math.max(foreground, background) + 0.05) / (Math.min(foreground, background) + 0.05);
    }

    const warnings = [...document.querySelectorAll('.text-warning')];
    const parts = new Set(
      warnings.flatMap((warning) =>
        [warning, ...warning.querySelectorAll('*')].filter((element) => {
          const hasText = [...element.childNodes].some((node) => node.nodeType === 3 && node.textContent?.trim());
          return (
            (hasText || element.matches('.iconify')) &&
            element.checkVisibility() &&
            getComputedStyle(element).color === getComputedStyle(warning).color
          );
        }),
      ),
    );
    return [...parts].map((element) => ({
      isIcon: element.matches('.iconify'),
      ratio: measure(element),
      text: element.textContent?.trim() || element.className,
    }));
  });
}

/** Check the contrast of all warnings on the open page in both modes. */
async function expectReadableWarnings(page: Page, name: string, texts: string[]): Promise<void> {
  for (const mode of ['light', 'dark']) {
    await page.evaluate((value) => window.localStorage.setItem('nuxt-color-mode', value), mode);
    await page.reload();
    await expect(page.locator('html')).toContainClass(mode);
    await expect
      .poll(async () => (await measureWarnings(page)).map(({ text }) => text))
      .toEqual(expect.arrayContaining(texts));
    await page.evaluate(() => Promise.allSettled(document.getAnimations().map(({ finished }) => finished)));
    await page.screenshot({ path: test.info().outputPath(`${name}-${mode}.png`) });
    const [text, warning] = await page.evaluate(() =>
      ['--ui-text-warning', '--ui-warning'].map((name) =>
        getComputedStyle(document.documentElement).getPropertyValue(name),
      ),
    );
    expect(text === warning).toBe(mode === 'dark');
    for (const { isIcon, ratio, text } of await measureWarnings(page))
      expect(ratio, `${text} (${mode})`).toBeGreaterThanOrEqual(isIcon ? 3 : 4.5);
  }
}

test('show a readable alert in the inbox', async ({ page }) => {
  const overrides = { approvalBlocker: 'NO_CHECKS', decisions: ['REJECT'], kind: 'PULL_REQUEST' };
  await mockInbox(page, [createItem('item-41', overrides)]);
  await page.goto('/inbox/item-41');
  await expectReadableWarnings(page, 'inbox', [
    'Approval is not possible yet',
    'No checks are known for this commit yet. Only pull requests with passed checks are merged.',
  ]);
});

test('show a readable alert, button, and counter for workflows that await approval', async ({ page }) => {
  await mockWorkspace(page);
  await page.route('**/api/v1/dashboard/awaiting-approval', (route) => route.fulfill({ json: [{ id: 'run-1' }] }));
  await mockTable(page, 'workflow-runs/awaiting-approval', {
    rows: [
      {
        displayTitle: 'Deploy pull request',
        id: 'run-1',
        providerCreatedAt: '2026-09-09T08:00:00.000Z',
        providerType: 'GITHUB',
        repositoryId: 'repository-1',
        repositoryName: 'ezrepo',
        repositoryOwner: 'tobiaswaelde',
        reviewUrl: null,
        url: 'https://github.com/tobiaswaelde/ezrepo/actions/runs/42',
      },
    ],
  });
  await page.goto('/workflows/awaiting-approval');
  await expect(page.getByRole('link', { name: 'Approve in provider' })).toBeVisible();
  await expectReadableWarnings(page, 'awaiting-approval', [
    '1',
    'Approval remains with the provider',
    'Approve in provider',
  ]);
});

test('show a readable badge for the severity of an alert', async ({ page }) => {
  await mockWorkspace(page);
  await page.goto('/alerts/alert-1');
  await expectReadableWarnings(page, 'alert', ['High']);
});

test('show a readable hint in the automation settings', async ({ page }) => {
  await mockWorkspace(page);
  await page.route('**/api/v1/repositories/repository-1', (route) =>
    route.fulfill({
      json: { ...repository, agentTasksEnabledAt: '2026-09-09T08:00:00.000Z', codingProjectKey: null },
    }),
  );
  await page.goto('/repositories/repository-1/automation');
  await expectReadableWarnings(page, 'automation', [
    'Enter the project under “Coding agent” first. Until then, issues cannot be approved.',
  ]);
});

test('show a readable notice about missing provider accounts', async ({ page }) => {
  await mockWorkspace(page);
  await mockTable(page, 'provider-accounts', { rows: [] });
  await page.goto('/repositories?dialog=add');
  await expectReadableWarnings(page, 'missing-provider', [
    'Add and enable a provider account before adding a repository.',
  ]);
});
