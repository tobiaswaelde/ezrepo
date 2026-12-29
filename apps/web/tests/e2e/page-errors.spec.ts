import { expect, test, type Page } from '@playwright/test';

import { expectNoHorizontalOverflow, mockWorkspace } from './workspace.fixture';

/** Pages from the bug report with the parts that failed there. */
const reportedPages = [
  { empty: 'No repositories are tracked.', parts: 'Repositories, Webhook status', path: '/repositories' },
  { parts: 'Issues, Summary, Filter options, Repository filter', path: '/issues' },
  { parts: 'Pull requests, Summary, Filter options, Repository filter', path: '/pull-requests' },
  { parts: 'Package updates, Summary, Approved updates', path: '/updates' },
  { parts: 'Workflow runs, Repository filter', path: '/workflow-runs' },
  { parts: 'Alerts, Summary, Filter options', path: '/alerts/dependencies' },
  { parts: 'Notifications, Browser notifications, Recipients and repositories', path: '/notifications' },
  { parts: 'Delivery history', path: '/notifications/history' },
  { parts: 'Provider accounts', path: '/admin/providers' },
  { parts: 'Users', path: '/admin/users' },
];

function pageError(page: Page) {
  return page.locator('[data-page-error]');
}

for (const { empty, parts, path } of reportedPages) {
  test(`shows one error with all failed parts on ${path}`, async ({ page }) => {
    await mockWorkspace(page, { fail: () => true });
    await page.goto(path);

    await expect(pageError(page)).toHaveText(new RegExp(`^Could not load: ${parts}\\s*Try again$`));
    await expect(pageError(page)).toHaveCount(1);
    await expect(page.getByText('Not available', { exact: true })).toBeVisible();
    if (empty) await expect(page.getByText(empty)).toHaveCount(0);
    for (const width of [1169, 390]) {
      await page.setViewportSize({ height: 800, width });
      await expectNoHorizontalOverflow(page);
    }
  });
}

test('keeps the issues usable when only the repository filter fails', async ({ page }) => {
  let fail = true;
  await mockWorkspace(page, { fail: (path) => fail && path === 'repositories' });
  await page.goto('/issues');

  await expect(pageError(page)).toContainText('Could not load: Repository filter');
  await expect(page.getByText('No matching work items.')).toBeVisible();

  fail = false;
  await pageError(page).getByRole('button', { name: 'Try again' }).click();
  await expect(pageError(page)).toHaveCount(0);
});

test('keeps parts in the message that fail again', async ({ page }) => {
  let recovered = false;
  await mockWorkspace(page, { fail: (path) => !recovered || path === 'package-updates/overview' });
  await page.goto('/updates');
  await expect(pageError(page)).toContainText('Package updates, Summary, Approved updates');

  recovered = true;
  await pageError(page).getByRole('button', { name: 'Try again' }).click();
  await expect(pageError(page)).toHaveText(/^Could not load: Summary\s*Try again$/);
});

test('shows a notice and an error with equal spacing', async ({ page }) => {
  await mockWorkspace(page, { fail: () => true });
  await page.goto('/admin/providers?oauth=failed');

  const area = await page.locator('[data-page-alerts]').boundingBox();
  const alerts = page.locator('[data-page-alerts] > *');
  await expect(alerts).toHaveCount(2);
  const [first, second] = [await alerts.nth(0).boundingBox(), await alerts.nth(1).boundingBox()];
  const top = first!.y - area!.y;
  const between = second!.y - (first!.y + first!.height);
  const bottom = area!.y + area!.height - (second!.y + second!.height);
  expect(Math.round(between)).toBe(Math.round(top));
  expect(Math.abs(bottom - top)).toBeLessThanOrEqual(1);
});
