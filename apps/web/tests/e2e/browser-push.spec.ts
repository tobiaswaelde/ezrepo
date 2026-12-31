import { createHash } from 'node:crypto';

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
  await expect(card(page)).not.toContainText('operating system');
});

test('offers to enable the device when push is available', async ({ page }) => {
  await mockWorkspace(page);
  await mockConfigured(page);
  await page.goto('/notifications');
  await expect(card(page)).toContainText('0 browser devices are registered for your account.');
  await expect(card(page)).toContainText('Your operating system may block them for the browser.');
  await expect(card(page).getByRole('button', { name: 'Enable on this device' })).toBeEnabled();
});

/** Public keys with a valid length, as the API returns them. */
const [oldKey, newKey] = [1, 2].map((value) =>
  Buffer.from(Uint8Array.from({ length: 65 }, (_, index) => (index ? value : 4))).toString('base64url'),
) as [string, string];
const oldEndpoint = 'https://push.example.com/old';
const newEndpoint = 'https://push.example.com/new-1';

function hash(endpoint: string): string {
  return createHash('sha256').update(endpoint).digest('hex');
}

/** Replace the push service, which browsers under test cannot reach, and keep its rules for keys. */
async function mockPushManager(page: Page, options: { existingKey?: string; permission?: string } = {}) {
  await page.addInitScript(
    ({ endpoint, existingKey, permission }) => {
      const decode = (key: string) =>
        Uint8Array.from(window.atob(key.replace(/-/g, '+').replace(/_/g, '/')), (character) => character.charCodeAt(0));
      const storage = window.sessionStorage;
      const create = (value: string, key: string) => ({
        endpoint: value,
        options: { applicationServerKey: decode(key).buffer },
        toJSON: () => ({ endpoint: value, keys: { auth: 'auth', p256dh: 'p256dh' } }),
        unsubscribe: async () => storage.setItem('push', ''),
      });
      if (storage.getItem('push') === null)
        storage.setItem('push', existingKey ? JSON.stringify([endpoint, existingKey]) : '');
      const current = () => {
        const stored = storage.getItem('push');
        return stored ? create(...(JSON.parse(stored) as [string, string])) : null;
      };
      Object.assign(PushManager.prototype, {
        getSubscription: async () => current(),
        subscribe: async ({ applicationServerKey }: { applicationServerKey: Uint8Array }) => {
          const registration = await navigator.serviceWorker.getRegistration('/');
          if (!registration?.active) throw new DOMException('no active Service Worker', 'AbortError');
          if (current()) throw new DOMException('A subscription with another key exists.', 'InvalidStateError');
          const count = Number(storage.getItem('count') ?? 0) + 1;
          storage.setItem('count', String(count));
          const key = window
            .btoa(String.fromCharCode(...applicationServerKey))
            .replace(/\+/g, '-')
            .replace(/\//g, '_')
            .replace(/=+$/, '');
          storage.setItem('push', JSON.stringify([`https://push.example.com/new-${count}`, key]));
          return current();
        },
      });
      Notification.requestPermission = async () => permission as NotificationPermission;
    },
    { endpoint: oldEndpoint, existingKey: options.existingKey, permission: options.permission ?? 'granted' },
  );
}

/** Keep the subscriptions of the current user like the API. */
async function mockServer(page: Page, endpoints: string[] = []) {
  const server = { endpoints: new Set(endpoints), requests: [] as string[] };
  await mockWorkspace(page);
  await page.route('**/api/v1/browser-push', (route) =>
    route.fulfill({
      json: {
        available: true,
        endpointHashes: [...server.endpoints].map(hash),
        publicKey: newKey,
        subscriptionCount: server.endpoints.size,
      },
    }),
  );
  await page.route('**/api/v1/browser-push/subscriptions', (route) => {
    const { endpoint } = route.request().postDataJSON() as { endpoint: string };
    const method = route.request().method();
    server.requests.push(`${method} ${endpoint}`);
    if (method === 'POST') server.endpoints.add(endpoint);
    else server.endpoints.delete(endpoint);
    return route.fulfill({ status: 204 });
  });
  return server;
}

test('enables and disables the device', async ({ page }) => {
  await mockPushManager(page);
  const server = await mockServer(page);
  await page.goto('/notifications');
  await card(page).getByRole('button', { name: 'Enable on this device' }).click();
  await expect(card(page)).toContainText('1 browser devices');
  await page.reload();
  await card(page).getByRole('button', { name: 'Disable on this device' }).click();
  await expect(card(page).getByRole('button', { name: 'Enable on this device' })).toBeEnabled();
  expect(server.requests).toEqual([`POST ${newEndpoint}`, `DELETE ${newEndpoint}`]);
});

for (const { existingKey, name, endpoints } of [
  { endpoints: [], existingKey: newKey, name: 'the server does not know for this user' },
  { endpoints: [oldEndpoint], existingKey: oldKey, name: 'belongs to an old key' },
])
  test(`replaces a subscription that ${name}`, async ({ page }) => {
    await mockPushManager(page, { existingKey });
    const server = await mockServer(page, endpoints);
    await page.goto('/notifications');
    await card(page).getByRole('button', { name: 'Enable on this device' }).click();
    await expect(card(page).getByRole('button', { name: 'Disable on this device' })).toBeEnabled();
    expect(server.requests).toEqual([`DELETE ${oldEndpoint}`, `POST ${newEndpoint}`]);
    expect([...server.endpoints]).toEqual([newEndpoint]);
  });

test('shows a device as enabled when the server knows its subscription', async ({ page }) => {
  await mockPushManager(page, { existingKey: newKey });
  await mockServer(page, [oldEndpoint]);
  await page.goto('/notifications');
  await expect(card(page).getByRole('button', { name: 'Disable on this device' })).toBeEnabled();
});

const blocked = 'Your browser blocks notifications from ezRepo.';
const failed = 'Browser notifications could not be updated.';

for (const [permission, message] of [
  ['denied', blocked],
  ['default', null],
] as const)
  test(`handles the permission "${permission}"`, async ({ page }) => {
    await mockPushManager(page, { permission });
    const server = await mockServer(page);
    await page.goto('/notifications');
    const button = card(page).getByRole('button', { name: 'Enable on this device' });
    await expect(button).toBeEnabled();
    await button.click();
    await expect(button).toBeEnabled();
    if (message) await expect(page.getByText(message)).toBeVisible();
    else await expect(page.getByText(blocked)).toHaveCount(0);
    await expect(page.getByText(failed)).toHaveCount(0);
    expect(server.requests).toEqual([]);
  });

test('keeps the button loading and reports a failed registration', async ({ page }) => {
  await mockPushManager(page);
  await mockServer(page);
  let answer = (): void => undefined;
  const answered = new Promise<void>((resolve) => (answer = resolve));
  await page.route('**/api/v1/browser-push/subscriptions', async (route) => {
    await answered;
    await route.fulfill({ json: {}, status: 500 });
  });
  await page.goto('/notifications');
  const button = card(page).getByRole('button', { name: 'Enable on this device' });
  await button.click();
  await expect(button).toBeDisabled();
  answer();
  await expect(page.getByText(failed)).toBeVisible();
  await expect(page.getByText(blocked)).toHaveCount(0);
  await expect(button).toBeEnabled();
});

test('waits until the service worker is active', async ({ page }) => {
  await mockPushManager(page);
  await mockServer(page);
  // The worker starts only after the button was used, because its script arrives late.
  let start = (): void => undefined;
  const started = new Promise<void>((resolve) => (start = resolve));
  await page.context().route('**/sw.js', async (route) => {
    await started;
    await route.fallback();
  });
  await page.goto('/notifications');
  const button = card(page).getByRole('button', { name: 'Enable on this device' });
  await button.click();
  await expect(button).toBeDisabled();
  const isActive = () =>
    page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration('/'))?.active));
  expect(await isActive()).toBe(false);
  start();
  await expect(card(page).getByRole('button', { name: 'Disable on this device' })).toBeEnabled();
});
