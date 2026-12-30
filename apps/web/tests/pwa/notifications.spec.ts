import { expect, test, type BrowserContext, type Page, type Worker } from '@playwright/test';

const origin = 'http://127.0.0.1:3310';
const payload = { body: 'example/shop\nDeploy', title: 'Workflow run failed', url: `${origin}/auth/signin?from=push` };

// The smaller browser that Playwright uses by default cannot show notifications.
test.use({ channel: 'chromium' });

/** Open the application and return its active service worker. */
async function openApplication(context: BrowserContext, page: Page): Promise<Worker> {
  await context.grantPermissions(['notifications'], { origin });
  await page.route('**/api/v1/auth/setup-status', (route) => route.fulfill({ json: { initialized: true } }));
  await page.goto('/auth/signin');
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.ready).active?.state))
    .toBe('activated');
  return context.serviceWorkers()[0] ?? context.waitForEvent('serviceworker');
}

/**
 * Deliver a message to the service worker as the push service of the browser does, and return the shown notifications.
 *
 * Chromium forgets a notification when a page asks for the list before the notification is on the screen. So the list is
 * read only after the service worker has finished showing it.
 */
async function deliverPushMessage(context: BrowserContext, page: Page, worker: Worker, message: object) {
  await worker.evaluate(() => {
    const { registration } = globalThis as unknown as { registration: ServiceWorkerRegistration };
    const showNotification = registration.showNotification.bind(registration);
    registration.showNotification = async (...content) => {
      await showNotification(...content);
      Object.assign(globalThis, { notificationShown: true });
    };
  });
  const session = await context.newCDPSession(page);
  const registrationId = new Promise<string>((resolve) =>
    session.on('ServiceWorker.workerRegistrationUpdated', ({ registrations }) => {
      const match = registrations.find(({ isDeleted, scopeURL }) => !isDeleted && scopeURL === `${origin}/`);
      if (match) resolve(match.registrationId);
    }),
  );
  await session.send('ServiceWorker.enable');
  await session.send('ServiceWorker.deliverPushMessage', {
    data: JSON.stringify(message),
    origin,
    registrationId: await registrationId,
  });
  await expect.poll(() => worker.evaluate(() => 'notificationShown' in globalThis)).toBe(true);
  return readNotifications(page);
}

/** Read the notifications that the browser shows for the application. */
async function readNotifications(page: Page) {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return (await registration.getNotifications()).map(({ body, data, icon, title }) => ({ body, data, icon, title }));
  });
}

/** Click the shown notification. Only the last step is replaced, because browsers allow it only for real clicks. */
async function clickNotification(worker: Worker): Promise<{ focused: string[]; opened: string[] }> {
  return worker.evaluate(async () => {
    const scope = globalThis as unknown as {
      clients: { matchAll: (options: object) => Promise<{ focus: () => Promise<void>; url: string }[]> };
      dispatchEvent: (event: Event) => boolean;
      registration: ServiceWorkerRegistration;
    };
    const { clients } = scope;
    const matchAll = clients.matchAll.bind(clients);
    const focused: string[] = [];
    const opened: string[] = [];
    Object.assign(clients, {
      matchAll: async (options: object) =>
        (await matchAll(options)).map(({ url }) => ({ focus: async () => focused.push(url), url })),
      openWindow: async (url: string) => opened.push(url),
    });
    const [notification] = await scope.registration.getNotifications();
    const NotificationEvent = (
      globalThis as unknown as { NotificationEvent: new (type: string, init: object) => Event }
    ).NotificationEvent;
    scope.dispatchEvent(new NotificationEvent('notificationclick', { notification }));
    for (let attempt = 0; attempt < 50 && focused.length + opened.length === 0; attempt++)
      await new Promise((resolve) => setTimeout(resolve, 50));
    return { focused, opened };
  });
}

test('shows a push message as a notification', async ({ context, page }) => {
  const worker = await openApplication(context, page);
  expect(await deliverPushMessage(context, page, worker, payload)).toEqual([
    { body: payload.body, data: { url: payload.url }, icon: `${origin}/favicon.svg`, title: payload.title },
  ]);
});

test('opens the linked page in a new tab', async ({ context, page }) => {
  const worker = await openApplication(context, page);
  await deliverPushMessage(context, page, worker, payload);
  expect(await clickNotification(worker)).toEqual({ focused: [], opened: [payload.url] });
  await expect.poll(() => readNotifications(page)).toEqual([]);
});

test('focuses a tab that already shows the linked page', async ({ context, page }) => {
  const worker = await openApplication(context, page);
  const url = `${origin}/auth/signin`;
  await deliverPushMessage(context, page, worker, { ...payload, url });
  expect(await clickNotification(worker)).toEqual({ focused: [url], opened: [] });
});

test('shows a message without content', async ({ context, page }) => {
  const worker = await openApplication(context, page);
  expect(await deliverPushMessage(context, page, worker, {})).toMatchObject([{ body: '', title: 'ezRepo' }]);
  expect(await clickNotification(worker)).toEqual({ focused: [], opened: [`${origin}/`] });
});
