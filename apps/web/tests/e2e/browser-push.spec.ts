import { expect, test, type Page } from '@playwright/test';

import { docsUrl } from '../../app/util/docs-links';
import { expectNoHorizontalOverflow, mockWorkspace } from './workspace.fixture';

const configured = { available: true, endpointHashes: [], publicKey: 'invented', subscriptionCount: 0 };
const variables = ['WEB_PUSH_VAPID_PUBLIC_KEY', 'WEB_PUSH_VAPID_PRIVATE_KEY', 'WEB_PUSH_VAPID_SUBJECT'];

/** Answer the status request with a configured API. */
async function mockConfigured(page: Page): Promise<void> {
  await page.route('**/api/v1/browser-push', (route) => route.fulfill({ json: configured }));
}

function card(page: Page) {
  return page.locator('[data-guide="browser-push"]');
}

test('names the missing configuration for administrators', async ({ page }, testInfo) => {
  await mockWorkspace(page);
  await page.goto('/notifications');
  for (const variable of variables) await expect(card(page)).toContainText(variable);
  await expect(card(page).getByRole('button', { name: 'Browser push unavailable' })).toBeDisabled();
  await expect(card(page).getByRole('link', { name: 'How to set it up' })).toHaveAttribute(
    'href',
    docsUrl('browserPush'),
  );
  for (const theme of ['light', 'dark']) {
    await page.evaluate((mode) => window.localStorage.setItem('nuxt-color-mode', mode), theme);
    await page.reload();
    for (const width of [1280, 360]) {
      await page.setViewportSize({ height: 720, width });
      await expect(card(page)).toContainText(variables[0]!);
      await expectNoHorizontalOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`missing-${theme}-${width}.png`) });
    }
  }
});

test('asks other users to contact an administrator', async ({ page }) => {
  await mockWorkspace(page, { role: 'VIEWER' });
  await page.goto('/notifications');
  await expect(card(page)).toContainText('Please contact an administrator.');
  await expect(card(page)).not.toContainText('WEB_PUSH');
  await expect(card(page).getByRole('link', { name: 'How to set it up' })).toHaveCount(0);
});

test('tells a failed status request apart from a missing configuration', async ({ page }) => {
  let fail = true;
  await mockWorkspace(page, { fail: (path) => fail && path === 'browser-push' });
  await page.goto('/notifications');
  await expect(card(page)).toContainText('The status of browser notifications could not be loaded.');
  await expect(card(page)).not.toContainText('WEB_PUSH');

  fail = false;
  await page.locator('[data-page-error]').getByRole('button', { name: 'Try again' }).click();
  await expect(card(page)).toContainText(variables[0]!);
});

test('asks for a secure connection over HTTP', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'isSecureContext', { value: false }));
  await mockWorkspace(page);
  await mockConfigured(page);
  await page.goto('/notifications');
  await expect(card(page)).toContainText('Open ezRepo with an HTTPS address.');
  await expect(card(page).getByRole('button', { name: 'Browser push unavailable' })).toBeDisabled();
});

test('explains a browser without push support', async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(window, 'PushManager'));
  await mockWorkspace(page);
  await mockConfigured(page);
  await page.goto('/notifications');
  await expect(card(page)).toContainText('This browser does not support push notifications.');
});

test('offers to enable the device when push is available', async ({ page }) => {
  await mockWorkspace(page);
  await mockConfigured(page);
  await page.goto('/notifications');
  await expect(card(page)).toContainText('0 browser devices are registered for your account.');
  await expect(card(page).getByRole('button', { name: 'Enable on this device' })).toBeEnabled();
});
