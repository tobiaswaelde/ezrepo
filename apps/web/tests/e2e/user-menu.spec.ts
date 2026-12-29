import { expect, test, type Page } from '@playwright/test';

import { expectNoHorizontalOverflow, mockWorkspace } from './workspace.fixture';

const longName = 'Maximiliane Alexandra von Hohenstein-Waldburg zu Oberammergau';
const picture = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

/** Open the dashboard as a user with the given personal data. */
async function openAs(page: Page, user: object): Promise<void> {
  await mockWorkspace(page);
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({ json: { id: 'user-1', role: 'SYSTEM_ADMIN', username: 'vera', ...user } }),
  );
  await page.goto('/');
}

const names = [
  { expected: 'Vera Admin', title: 'the full name', user: { firstName: 'Vera', lastName: 'Admin' } },
  { expected: 'Vera', title: 'only a first name', user: { firstName: 'Vera', lastName: null } },
  { expected: 'vera', title: 'the username without a name', user: { firstName: null, lastName: null } },
];

for (const { expected, title, user } of names) {
  test(`shows ${title} in the user menu button`, async ({ page }) => {
    await openAs(page, user);
    const button = page.getByRole('button', { name: expected, exact: true });
    await expect(button.locator('span').last()).toHaveText(expected);
    await expect(button).toHaveAttribute('title', expected);
    await expect(button).not.toContainText('@');
    await button.click();
    await expect(page.getByRole('menuitem')).toHaveText([
      /Settings/,
      /Language/,
      /Theme/,
      /Help/,
      /Keyboard shortcuts/,
      /Sign out/,
    ]);
  });
}

test('truncates a long name, also with the collapsed sidebar and on a phone', async ({ page }, testInfo) => {
  await openAs(page, { firstName: 'Maximiliane Alexandra', lastName: 'von Hohenstein-Waldburg zu Oberammergau' });
  const button = page.getByRole('button', { name: longName, exact: true });
  const text = button.getByText(longName);
  await expect(button).toHaveAttribute('title', longName);
  const isTruncated = () => text.evaluate((element) => element.scrollWidth > element.clientWidth);
  expect(await isTruncated()).toBe(true);
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('user-menu-long.png') });

  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await expect(text).toBeVisible();
  await expectNoHorizontalOverflow(page);

  await page.setViewportSize({ height: 844, width: 390 });
  await expect(text).toBeHidden();
  await expect(button).toBeVisible();
  await expectNoHorizontalOverflow(page);
});

test('shows the profile picture, or the initials without one', async ({ page }, testInfo) => {
  await openAs(page, { firstName: 'Vera', lastName: 'Admin' });
  const button = page.getByRole('button', { name: 'Vera Admin', exact: true });
  await expect(button.getByText('VA', { exact: true })).toBeVisible();
  await expect(button.locator('img')).toHaveCount(0);

  await openAs(page, { avatarUpdatedAt: '2026-12-01T00:00:00.000Z', firstName: 'Vera', lastName: 'Admin' });
  await page.route(/\/api\/v1\/users\/user-1\/avatar/, (route) =>
    route.fulfill({ body: picture, contentType: 'image/png' }),
  );
  await page.reload();
  await expect(button.locator('img')).toBeVisible();
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('user-menu-picture.png') });
});
