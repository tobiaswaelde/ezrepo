import { expect, test, type Page } from '@playwright/test';

const pageMeta = { hasNextPage: false, hasPrevPage: false, itemCount: 1, page: 1, pageCount: 1, perPage: 10 };

async function mockShell(page: Page): Promise<void> {
  await page.addInitScript(() => window.localStorage.setItem('ezrepo.access-token', 'playwright-access-token'));
  await page.route('**/api/v1/auth/me', (route) =>
    route.fulfill({
      json: {
        avatarUpdatedAt: null,
        firstName: null,
        id: 'user-1',
        lastName: null,
        role: 'SYSTEM_ADMIN',
        username: 'admin',
      },
    }),
  );
  await page.route('**/api/v1/health', (route) =>
    route.fulfill({ json: { api: 'ok', database: 'ok', providers: [], status: 'ok' } }),
  );
  await page.route('**/api/v1/version/latest', (route) => route.fulfill({ json: { latest: null } }));
  await page.route('**/api/v1/settings', (route) =>
    route.fulfill({ json: { dateTimeFormat: 'LOCALE_MEDIUM', workflowRunRetentionDays: 90 } }),
  );
  await page.route('**/api/v1/dashboard/**', (route) => route.fulfill({ json: [] }));
  await page.route('**/api/v1/browser-push', (route) =>
    route.fulfill({ json: { available: false, endpointHashes: [], publicKey: null, subscriptionCount: 0 } }),
  );
  await page.route('**/api/v1/notification-channels/manageable-repositories', (route) =>
    route.fulfill({ json: [{ id: 'repository-1', name: 'ezrepo', owner: 'tobiaswaelde' }] }),
  );
  await page.route('**/api/v1/users**', (route) =>
    route.fulfill({
      json: {
        items: [{ id: 'user-1', username: 'admin' }],
        meta: pageMeta,
      },
    }),
  );
}

test('shows global channel events and system-wide delivery history', async ({ page }) => {
  await mockShell(page);
  let channelQueryUrl: URL | undefined;
  await page.route('**/api/v1/notification-channels/query**', (route) => {
    channelQueryUrl = new URL(route.request().url());
    return route.fulfill({
      json: {
        items: [
          {
            browserRecipients: [],
            canManage: true,
            createdAt: '2026-09-14T10:00:00Z',
            deliveryMode: 'IMMEDIATE',
            enabled: true,
            eventSubscriptions: [
              { eventType: 'WORKFLOW_RUN_FAILED', repositoryIds: [], workflowPatterns: ['deploy-*'] },
            ],
            id: 'channel-1',
            name: 'Operations',
            requiresReconfiguration: false,
            type: 'GOTIFY',
            updatedAt: '2026-09-14T10:00:00Z',
            urgentSeverity: 'HIGH',
            urlScheme: 'gotifys',
          },
        ],
        meta: pageMeta,
      },
    });
  });
  await page.route('**/api/v1/notification-channels/preview', async (route) => {
    expect(route.request().postDataJSON()).toEqual({
      eventSubscriptions: [{ eventType: 'WORKFLOW_RUN_FAILED', repositoryIds: [], workflowPatterns: ['deploy-*'] }],
    });
    await route.fulfill({
      json: {
        matches: [
          {
            eventType: 'WORKFLOW_RUN_FAILED',
            id: 'run-1',
            repositoryName: 'ezrepo',
            repositoryOwner: 'tobiaswaelde',
            url: 'https://example.com/run/1',
            workflowName: 'deploy-production',
          },
        ],
        status: 'MATCHES',
      },
    });
  });
  await page.route('**/api/v1/notification-deliveries/query**', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            attempts: [
              {
                attempt: 1,
                browserPushSubscriptionId: null,
                createdAt: '2026-09-14T10:00:00Z',
                deliveredAt: null,
                deviceLabel: null,
                error: 'The notification service rejected the credentials (401).',
                id: 'attempt-1',
                notificationChannelId: 'channel-1',
                notificationChannelName: 'Operations',
                notificationChannelType: 'GOTIFY',
              },
            ],
            createdAt: '2026-09-14T10:00:00Z',
            dueAt: '2026-09-14T11:00:00Z',
            eventType: 'WORKFLOW_RUN_FAILED',
            finalError: 'The notification service rejected the credentials (401).',
            id: 'delivery-1',
            kind: 'EVENT',
            nextAttemptAt: null,
            notificationChannelId: 'channel-1',
            notificationChannelName: 'Operations',
            notificationChannelType: 'GOTIFY',
            repositoryId: 'repository-1',
            repositoryName: 'ezrepo',
            repositoryOwner: 'tobiaswaelde',
            requestedByUsername: null,
            status: 'FAILED',
            subjectKind: 'WORKFLOW_RUN',
            subjectTitle: 'deploy-production',
            subjectUrl: 'https://example.com/run/1',
            updatedAt: '2026-09-14T10:00:00Z',
          },
        ],
        meta: pageMeta,
      },
    }),
  );

  await page.goto('/notifications');
  const primaryNavigation = page.getByRole('navigation', { name: 'Primary navigation' });
  await expect(primaryNavigation.getByRole('button', { name: 'Notifications' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  const notificationNavigation = primaryNavigation.getByRole('region', { name: 'Notifications' });
  await expect(notificationNavigation.getByRole('link', { name: 'Channels', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.locator('[data-page-navigation]')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Rules', exact: true })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: 'Operations' })).toBeVisible();
  await expect(page.getByText('Workflow failed', { exact: true })).toBeVisible();
  const channelFields = channelQueryUrl?.searchParams.get('fields')?.split(',') ?? [];
  expect(channelFields).toEqual(
    expect.arrayContaining(['urlScheme', 'browserRecipients', 'deliveryMode', 'urgentSeverity', 'eventSubscriptions']),
  );
  expect(channelFields).not.toContain('target');
  expect(channelFields).not.toContain('events');

  const addChannel = page.getByRole('button', { name: 'Add channel' });
  await addChannel.click();
  const dialog = page.getByRole('dialog', { name: 'Add notification channel' });
  await expect(dialog.getByText('Events', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('heading', { level: 4 })).toHaveText([
    'Workflow runs',
    'Pull requests',
    'Issues',
    'Security alerts',
    'Package updates',
    'Inbox',
  ]);
  const securityEvents = dialog.getByRole('group', { name: 'Security alerts' });
  await expect(securityEvents.getByRole('checkbox', { name: /alert (opened|resolved)$/ })).toHaveCount(6);
  await expect(dialog.getByRole('checkbox', { name: 'Dependency alert opened' })).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Secret scanning alert resolved' })).toBeVisible();
  await expect(dialog.locator(':focus')).toHaveCount(1);
  await dialog.getByRole('checkbox', { name: 'Workflow failed' }).check();
  await expect(dialog.getByText('Repository filters')).toBeVisible();
  await expect(dialog.getByText('Workflow patterns')).toBeVisible();
  await dialog.getByRole('textbox', { name: 'Workflow patterns' }).fill('deploy-*');
  await dialog.getByRole('button', { name: 'Preview matching runs' }).click();
  await expect(dialog.getByText('1 recent workflow runs match this rule.')).toBeVisible();
  await expect(dialog.getByRole('link', { name: /tobiaswaelde\/ezrepo · deploy-production/ })).toHaveAttribute(
    'href',
    'https://example.com/run/1',
  );
  await page.keyboard.press('Escape');
  await expect(addChannel).toBeFocused();

  await notificationNavigation.getByRole('link', { name: 'Delivery history', exact: true }).click();
  await expect(page.getByText('deploy-production')).toBeVisible();
  await page.getByRole('button', { name: 'View delivery details' }).click();
  await expect(page.getByRole('dialog', { name: 'Delivery details' })).toContainText(
    'The service rejected the credentials. Check the token or password. (401)',
  );
  await expect(page.getByRole('dialog', { name: 'Delivery details' })).toContainText('Digest');
  await page.setViewportSize({ height: 844, width: 390 });
  await expect(page.getByRole('dialog', { name: 'Delivery details' })).toBeVisible();
});

test('redirects the removed rules route to global channels', async ({ page }) => {
  await mockShell(page);
  await page.route('**/api/v1/notification-channels/query**', (route) =>
    route.fulfill({ json: { items: [], meta: { ...pageMeta, itemCount: 0, pageCount: 0 } } }),
  );

  await page.goto('/notifications/rules');

  await expect(page).toHaveURL(/\/notifications$/);
});

test('creates and edits an hourly Telegram channel', async ({ page }) => {
  await mockShell(page);
  const requests: Array<{ body: Record<string, unknown>; method: string }> = [];
  let channel: Record<string, unknown> | undefined;
  await page.route('**/api/v1/notification-channels/query**', (route) =>
    route.fulfill({ json: { items: channel ? [channel] : [], meta: pageMeta } }),
  );
  await page.route(/\/api\/v1\/notification-channels(?:\/channel-1)?$/, async (route) => {
    const { configuration, ...body } = route.request().postDataJSON() as Record<string, unknown>;
    requests.push({ body: { ...body, configuration }, method: route.request().method() });
    channel = {
      ...channel,
      ...body,
      browserRecipients: [],
      canManage: true,
      id: 'channel-1',
      requiresReconfiguration: false,
      type: 'TELEGRAM',
      updatedAt: '2026-12-27T10:00:00Z',
      urlScheme: 'tgram',
    };
    await route.fulfill({ json: channel });
  });

  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Add channel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Add notification channel' });
  await dialog.getByRole('textbox', { name: /^Name/ }).fill('Phone');
  await dialog.getByRole('combobox', { name: 'Type' }).click();
  await page.getByRole('option', { name: 'Telegram' }).click();
  await dialog.getByLabel('Bot token').fill('123456789:example');
  await dialog.getByLabel('Chat ID').fill('-1001234567890');
  await expect(dialog.getByText('Send immediately from severity')).toHaveCount(0);
  await dialog.getByRole('combobox', { name: 'Delivery' }).click();
  await page.getByRole('option', { name: 'Hourly digest' }).click();
  await expect(dialog.getByRole('combobox', { name: 'Send immediately from severity' })).toHaveText('High or above');
  await dialog.getByRole('checkbox', { name: 'New issue' }).check();
  await dialog.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('cell', { name: 'Hourly digest' })).toBeVisible();
  expect(requests[0]).toMatchObject({
    body: {
      configuration: { botToken: '123456789:example', chatId: '-1001234567890' },
      deliveryMode: 'HOURLY',
      type: 'TELEGRAM',
      urgentSeverity: 'HIGH',
    },
    method: 'POST',
  });

  await page.getByRole('button', { name: 'Edit channel' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit notification channel' });
  await expect(editDialog.getByRole('combobox', { name: 'Delivery' })).toHaveText('Hourly digest');
  await editDialog.getByRole('combobox', { name: 'Send immediately from severity' }).click();
  await page.getByRole('option', { name: 'Never' }).click();
  await editDialog.getByRole('button', { name: 'Save' }).click();
  await expect(editDialog).toBeHidden();
  expect(requests[1]).toMatchObject({ body: { deliveryMode: 'HOURLY', urgentSeverity: null }, method: 'PATCH' });
  expect(requests[1]?.body.configuration).toBeUndefined();

  await page.getByRole('button', { name: 'Edit channel' }).click();
  await expect(editDialog.getByRole('combobox', { name: 'Send immediately from severity' })).toHaveText('Never');
});

test('selects and clears the events of a group', async ({ page }) => {
  await mockShell(page);
  let saved: { eventSubscriptions: unknown[] } | undefined;
  await page.route('**/api/v1/notification-channels/query**', (route) =>
    route.fulfill({
      json: {
        items: [
          {
            browserRecipients: [],
            canManage: true,
            deliveryMode: 'IMMEDIATE',
            enabled: true,
            eventSubscriptions: [
              { eventType: 'WORKFLOW_RUN_FAILED', repositoryIds: ['repository-1'], workflowPatterns: ['deploy-*'] },
              { eventType: 'WORK_ITEM_ACTION_REQUIRED', repositoryIds: [], workflowPatterns: [] },
              { eventType: 'WORK_ITEM_STATUS_CHANGED', repositoryIds: [], workflowPatterns: [] },
            ],
            id: 'channel-1',
            name: 'Phone',
            type: 'TELEGRAM',
            updatedAt: '2026-12-27T10:00:00Z',
            urlScheme: 'tgram',
          },
        ],
        meta: pageMeta,
      },
    }),
  );
  await page.route('**/api/v1/notification-channels/channel-1', async (route) => {
    saved = route.request().postDataJSON();
    await route.fulfill({ json: {} });
  });
  await page.setViewportSize({ height: 800, width: 360 });
  await page.goto('/notifications');
  await page.getByRole('button', { name: 'Edit channel' }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit notification channel' });
  const workflows = dialog.getByRole('checkbox', { name: 'Workflow runs', exact: true });
  const issues = dialog.getByRole('checkbox', { name: 'Issues', exact: true });
  await expect(workflows).toHaveAttribute('aria-checked', 'mixed');
  await expect(dialog.getByRole('checkbox', { name: 'Inbox', exact: true })).toBeChecked();
  await expect(issues).not.toBeChecked();

  await workflows.click();
  await expect(workflows).toBeChecked();
  await expect(dialog.getByRole('checkbox', { name: 'Workflow succeeded' })).toBeChecked();
  const patterns = dialog.getByRole('group', { name: 'Workflow runs' }).getByLabel('Workflow patterns');
  await expect(patterns).toHaveCount(3);
  await expect(patterns.nth(1)).toHaveValue('deploy-*');
  await workflows.click();
  await expect(workflows).not.toBeChecked();
  await expect(patterns).toHaveCount(0);
  await workflows.click();
  await expect(patterns.nth(1)).toHaveValue('deploy-*');
  await dialog.getByRole('checkbox', { name: 'Workflow succeeded' }).click();
  await expect(workflows).toHaveAttribute('aria-checked', 'mixed');

  await issues.focus();
  await page.keyboard.press('Space');
  await expect(issues).toBeChecked();
  expect(await dialog.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  expect(saved?.eventSubscriptions).toEqual([
    { eventType: 'WORKFLOW_RUN_FAILED', repositoryIds: ['repository-1'], workflowPatterns: ['deploy-*'] },
    { eventType: 'WORKFLOW_RUN_RECOVERED', repositoryIds: [], workflowPatterns: [] },
    { eventType: 'ISSUE_OPENED', repositoryIds: [], workflowPatterns: [] },
    { eventType: 'ISSUE_CLOSED', repositoryIds: [], workflowPatterns: [] },
    { eventType: 'ISSUE_REOPENED', repositoryIds: [], workflowPatterns: [] },
    { eventType: 'WORK_ITEM_ACTION_REQUIRED', repositoryIds: [], workflowPatterns: [] },
    { eventType: 'WORK_ITEM_STATUS_CHANGED', repositoryIds: [], workflowPatterns: [] },
  ]);
});

for (const [locale, button, title, reason, type, finalError] of [
  [
    'en',
    'Send test notification',
    'The test notification failed.',
    'The service rejected the credentials. Check the token or password. (401)',
    'TELEGRAM',
    'The notification service rejected the credentials (401).',
  ],
  [
    'de',
    'Testbenachrichtigung senden',
    'Die Testbenachrichtigung ist fehlgeschlagen.',
    'Der Dienst hat die Zugangsdaten abgelehnt. Prüfe das Token oder Passwort. (401)',
    'TELEGRAM',
    'The notification service rejected the credentials (401).',
  ],
  [
    'en',
    'Send test notification',
    'The test notification failed.',
    'All registered browser devices have expired. Enable them again. The operating system may also block notifications from the browser: check its notification settings and the focus mode.',
    'BROWSER_PUSH',
    'All browser push subscriptions of the recipients have expired.',
  ],
  [
    'de',
    'Testbenachrichtigung senden',
    'Die Testbenachrichtigung ist fehlgeschlagen.',
    'Alle registrierten Browser-Geräte sind abgelaufen. Aktiviere sie erneut. Möglicherweise blockiert auch das Betriebssystem Benachrichtigungen des Browsers: Prüfe dessen Benachrichtigungseinstellungen und den Fokusmodus.',
    'BROWSER_PUSH',
    'All browser push subscriptions of the recipients have expired.',
  ],
  [
    'en',
    'Send test notification',
    'The test notification failed.',
    null,
    'BROWSER_PUSH',
    'The notification channel failed.',
  ],
] as const) {
  test(`shows why a test notification failed (${type}, ${locale}, ${finalError})`, async ({
    context,
    page,
    baseURL,
  }) => {
    await context.addCookies([{ name: 'ezrepo-locale', url: baseURL!, value: locale }]);
    await mockShell(page);
    await page.route('**/api/v1/notification-channels/query**', (route) =>
      route.fulfill({
        json: {
          items: [
            {
              browserRecipients: [],
              canManage: true,
              deliveryMode: 'IMMEDIATE',
              enabled: true,
              eventSubscriptions: [],
              id: 'channel-1',
              name: 'Phone',
              type,
              updatedAt: '2026-12-27T10:00:00Z',
              urlScheme: 'tgram',
            },
          ],
          meta: pageMeta,
        },
      }),
    );
    await page.route('**/api/v1/notification-channels/channel-1/test', (route) =>
      route.fulfill({
        json: { finalError, status: 'FAILED' },
      }),
    );

    await page.goto('/notifications');
    await page.getByRole('button', { name: button }).click();

    await expect(page.getByText(title, { exact: true })).toBeVisible();
    if (reason) await expect(page.getByText(reason, { exact: true })).toBeVisible();
    else await expect(page.getByText(finalError)).toHaveCount(0);
  });
}
