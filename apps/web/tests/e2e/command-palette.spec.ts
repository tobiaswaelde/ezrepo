import { expect, test, type Page, type Route } from '@playwright/test';

import { createItem } from './inbox.fixture';
import { expectNoHorizontalOverflow, mockWorkspace } from './workspace.fixture';

const emptyPage = {
  items: [],
  meta: { hasNextPage: false, hasPrevPage: false, itemCount: 0, page: 1, pageCount: 0, perPage: 20 },
};
const providerAccount = {
  baseUrl: null,
  displayName: 'ezRepo GitHub',
  enabled: true,
  id: 'provider-1',
  lastSyncAt: null,
  providerType: 'GITHUB',
};
const repository = {
  enabled: true,
  id: 'repository-1',
  lastSyncAt: null,
  name: 'ezrepo',
  owner: 'tobiaswaelde',
  providerAccountId: 'provider-1',
  url: 'https://github.com/tobiaswaelde/ezrepo',
  workflowRunRetentionDays: null,
};
const workflowRun = {
  completedAt: '2026-09-10T00:01:00.000Z',
  displayTitle: 'Deploy main',
  durationMs: 60_000,
  id: 'workflow-run-1',
  providerCreatedAt: '2026-09-10T00:00:00.000Z',
  providerRunId: '42',
  providerType: 'GITHUB',
  repositoryId: 'repository-1',
  repositoryName: 'ezrepo',
  repositoryOwner: 'tobiaswaelde',
  startedAt: '2026-09-10T00:00:00.000Z',
  status: 'SUCCESS',
  url: 'https://github.com/tobiaswaelde/ezrepo/actions/runs/42',
  workflowName: 'ezRepo deployment',
};

const issue = { ...createItem('item-1').issue, number: '264', state: 'OPEN', title: 'Workflow table is empty' };
const pullRequest = {
  ...createItem('item-2', { kind: 'PULL_REQUEST' }).pullRequest,
  number: '7',
  state: 'MERGED',
  title: 'Speed up the flow',
};

/** Resource lists of the search with the entry that each of them finds. */
const resources: Record<string, object> = {
  issues: { ...issue, id: 'issue-1' },
  'provider-accounts': providerAccount,
  'pull-requests': { ...pullRequest, id: 'pull-request-1' },
  repositories: repository,
  'workflow-runs': workflowRun,
};

/** Answer the search requests of all lists, and return the requested addresses. */
async function mockSearch(page: Page, answer?: (route: Route, name: string, url: URL) => Promise<boolean>) {
  const requests: URL[] = [];
  for (const [name, item] of Object.entries(resources)) {
    await page.route(new RegExp(`/api/v1/${name}(?:\\?.*)?$`), async (route) => {
      const url = new URL(route.request().url());
      if (!url.searchParams.has('search') && !url.searchParams.has('where')) return route.fallback();
      requests.push(url);
      if (await answer?.(route, name, url)) return;
      const found = ['flow', 'repositories'].includes(url.searchParams.get('search') ?? '');
      return route.fulfill({ json: { ...emptyPage, items: found ? [item] : [] } });
    });
  }
  return requests;
}

/** Return the platform shortcut rendered by Nuxt UI's meta key. */
async function searchShortcut(page: Page): Promise<'Meta+K' | 'Control+K'> {
  return (await page.evaluate(() => /Macintosh|Mac OS X/.test(navigator.userAgent))) ? 'Meta+K' : 'Control+K';
}

/** Find the parts of the search. */
function searchParts(page: Page) {
  const palette = page.getByRole('dialog', { name: 'Search' });
  return {
    input: page.getByPlaceholder('Enter a name, title, or #number'),
    labels: palette.locator('[data-slot="label"]'),
    palette,
    trigger: page.getByRole('button', { name: 'Search', exact: true }),
  };
}

test('opens globally, restores focus, and supports keyboard navigation', async ({ page }, testInfo) => {
  await mockWorkspace(page);
  await mockSearch(page);
  await page.goto('/');
  const { input, labels, palette, trigger } = searchParts(page);
  const shortcut = await searchShortcut(page);

  await expect(trigger).toContainText('Search');
  await expect(trigger).toContainText('K');
  await expect(page.getByRole('banner').or(page.locator('header')).getByRole('combobox')).toHaveCount(0);
  await trigger.click();
  await expect(palette).toBeVisible();
  await expect(input).toBeFocused();
  await expect(labels).toHaveText(['Navigation', 'Actions']);
  await expect(palette.getByRole('option', { name: 'Settings', exact: true })).toBeVisible();
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('search-desktop.png') });
  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.keyboard.press(shortcut);
  await expect(input).toBeFocused();
  await page.keyboard.press(shortcut);
  await expect(palette).toHaveCount(0);

  await page.keyboard.press(shortcut);
  await expect(input).toBeFocused();
  await expect(palette.getByRole('option', { name: 'Dashboard', exact: true })).toHaveAttribute('data-highlighted');
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => palette.locator('[data-highlighted]').allTextContents()).toEqual(['Inbox']);
  await page.keyboard.press('ArrowDown');
  await expect.poll(() => palette.locator('[data-highlighted]').allTextContents()).toEqual(['All runs']);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/workflow-runs$/);
  await expect(palette).toHaveCount(0);
});

test('shows all kinds of results in order and ignores outdated answers', async ({ page }, testInfo) => {
  await mockWorkspace(page);
  const requests = await mockSearch(page, async (route, _name, url) => {
    if (url.searchParams.get('search') !== 'obsolete') return false;
    await new Promise((resolve) => setTimeout(resolve, 600));
    // The browser may already have aborted the outdated request, which is the desired outcome.
    await route
      .fulfill({ json: { ...emptyPage, items: [{ ...repository, name: 'obsolete' }] } })
      .catch(() => undefined);
    return true;
  });
  const aborted: string[] = [];
  page.on('requestfailed', (request) => aborted.push(request.url()));
  const byTerm = (term: string) => requests.filter(({ searchParams }) => searchParams.get('search') === term);
  await page.goto('/');
  const { input, labels, palette, trigger } = searchParts(page);
  await trigger.click();
  await input.fill('f');
  await expect(palette.getByRole('status').or(palette.getByRole('option')).first()).toBeVisible();
  await input.fill('obsolete');
  await expect.poll(() => byTerm('obsolete').length).toBe(5);
  await input.fill('repositories');
  await expect(labels).toHaveText([
    'Navigation',
    'Actions',
    'Repositories',
    'Issues',
    'Pull requests',
    'Workflow runs',
    'Provider accounts',
  ]);
  await input.fill('flow');
  await expect(labels).toHaveText([
    'Actions',
    'Repositories',
    'Issues',
    'Pull requests',
    'Workflow runs',
    'Provider accounts',
  ]);
  await expect(palette.getByRole('option', { name: /tobiaswaelde\/ezrepo/ }).first()).toHaveAttribute(
    'href',
    '/repositories/repository-1',
  );
  const issueOption = palette.getByRole('option', { name: /#264 Workflow table is empty/ });
  await expect(issueOption).toContainText('Open');
  await expect(issueOption).toHaveAttribute('href', '/issues/issue-1');
  const pullRequestOption = palette.getByRole('option', { name: /#7 Speed up the flow/ });
  await expect(pullRequestOption).toContainText('Merged');
  await expect(pullRequestOption).toHaveAttribute('href', '/pull-requests/pull-request-1');
  await expect(palette.getByRole('option', { name: /ezRepo deployment/ })).toHaveAttribute('href', workflowRun.url);
  await expect(palette.getByRole('option', { name: /ezRepo GitHub/ })).toHaveAttribute('href', '/admin/providers');
  await expect(palette).not.toContainText('obsolete');
  expect(byTerm('flow')).toHaveLength(5);
  expect(byTerm('f')).toHaveLength(0);
  expect(aborted.filter((url) => url.includes('search=obsolete'))).toHaveLength(5);
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('search-results.png') });

  await page.setViewportSize({ height: 844, width: 390 });
  await expect(palette).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('search-mobile.png') });
  await issueOption.click();
  await expect(page).toHaveURL(/\/issues\/issue-1$/);
  await expect(palette).toHaveCount(0);
  await expect(trigger).toBeVisible();
  await expect(trigger).toHaveText('', { useInnerText: true });
});

for (const input of ['#264', '264', '4']) {
  test(`puts issues and pull requests first for ${input}`, async ({ page }) => {
    await mockWorkspace(page);
    const number = input.replace('#', '');
    const requests = await mockSearch(page, async (route, name, url) => {
      if (!['issues', 'pull-requests'].includes(name)) return false;
      const where = url.searchParams.get('where');
      if (where) expect(JSON.parse(where)).toEqual({ number: { equals: number } });
      const items = where
        ? [{ ...issue, id: 'exact', number, title: 'Exact entry' }]
        : Array.from({ length: 9 }, (_, index) => ({ ...issue, id: `other-${index}`, number: `${number}${index}` }));
      await route.fulfill({ json: { ...emptyPage, items } });
      return true;
    });
    await page.goto('/');
    const { input: field, labels, palette, trigger } = searchParts(page);
    await trigger.click();
    await field.fill(input);
    await expect(labels.first()).toHaveText('Issues');
    await expect(labels.nth(1)).toHaveText('Pull requests');
    await expect(palette.getByRole('option').first()).toContainText(`#${number} Exact entry`);
    await expect(palette.getByRole('option', { name: /^#/ })).toHaveCount(10);
    const names = new Set(requests.map(({ pathname }) => pathname.split('/').at(-1)));
    expect(names.size).toBe(number.length > 1 ? 5 : 2);
  });
}

test('keeps other results when one kind fails, and retries it', async ({ page }) => {
  await mockWorkspace(page);
  let failing = true;
  const requests = await mockSearch(page, async (route, name) => {
    if (name !== 'issues' || !failing) return false;
    await route.fulfill({ status: 503 });
    return true;
  });
  await page.goto('/');
  const { input, palette, trigger } = searchParts(page);
  await trigger.click();
  await input.fill('flow');
  await expect(palette.getByRole('option', { name: /#7 Speed up the flow/ })).toBeVisible();
  const failure = palette.getByRole('option', { name: /Issues could not be loaded/ });
  await expect(failure).toContainText('Try again');
  const count = requests.length;
  failing = false;
  await failure.click();
  await expect(palette.getByRole('option', { name: /#264 Workflow table is empty/ })).toBeVisible();
  await expect(failure).toHaveCount(0);
  await expect(input).toHaveValue('flow');
  expect(requests).toHaveLength(count + 1);
});

test('hides administrative results and actions from viewers', async ({ page }) => {
  await mockWorkspace(page, { role: 'VIEWER' });
  const requests = await mockSearch(page);
  await page.goto('/');
  const { input, palette, trigger } = searchParts(page);
  await trigger.click();
  await expect(palette.getByRole('option', { name: 'Dashboard', exact: true })).toBeVisible();
  await expect(palette.getByText('Provider accounts', { exact: true })).toHaveCount(0);
  await expect(palette.getByText('Add provider account', { exact: true })).toHaveCount(0);
  await expect(palette.getByText('Add repository', { exact: true })).toHaveCount(0);
  await expect(palette.getByText('Add notification channel', { exact: true })).toHaveCount(0);
  await expect(palette.getByRole('option', { name: 'Sign out' })).toBeVisible();

  await input.fill('provider');
  await expect(palette.getByText('No results found.')).toBeVisible();
  expect(requests).toHaveLength(4);
  expect(requests.some(({ pathname }) => pathname.endsWith('/provider-accounts'))).toBe(false);

  for (const text of ['Add channel', 'Add repository']) {
    await input.fill(text);
    await expect(palette.getByText('No results found.')).toBeVisible();
  }
});

test('keeps the shortcuts quiet in inputs and while another dialog is open', async ({ page }) => {
  await mockWorkspace(page);
  await page.goto('/issues');
  const { input, palette } = searchParts(page);
  const shortcuts = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  const field = page.getByPlaceholder('Search number or title');
  await field.focus();
  await page.keyboard.type('/?');
  await expect(field).toHaveValue('/?');
  await expect(palette).toHaveCount(0);
  await expect(shortcuts).toHaveCount(0);

  await page.keyboard.press(await searchShortcut(page));
  await expect(input).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(palette).toHaveCount(0);

  await field.blur();
  await page.keyboard.press('?');
  await expect(shortcuts).toBeVisible();
  await page.keyboard.press('/');
  await page.keyboard.press(await searchShortcut(page));
  await expect(palette).toHaveCount(0);
  await page.keyboard.press('?');
  await expect(shortcuts).toHaveCount(0);
  await page.keyboard.press('/');
  await expect(input).toBeFocused();
  await expect(input).toHaveValue('');
});

const addDialogs = [
  { command: 'Add provider account', path: '/admin/providers', title: 'Add provider account' },
  { command: 'Add repository', path: '/repositories', title: 'Add repositories' },
  { command: 'Add notification channel', path: '/notifications', title: 'Add notification channel' },
];

for (const { command, path, title } of addDialogs) {
  test(`opens the dialog of the action ${command} on its page and by address`, async ({ page }) => {
    await mockWorkspace(page);
    await page.goto('/');
    const { input, palette, trigger } = searchParts(page);
    const dialog = page.getByRole('dialog', { name: title });

    await trigger.click();
    await input.fill(command);
    await palette.getByRole('option', { name: new RegExp(command) }).click();
    await expect(page).toHaveURL(new RegExp(`${path}\\?dialog=add$`));
    await expect(dialog).toBeVisible();
    await expect(palette).toHaveCount(0);
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0, { timeout: 500 });
    }).toPass();
    await expect(page).toHaveURL(new RegExp(`${path}$`));

    await trigger.click();
    await input.fill(command);
    await palette.getByRole('option', { name: new RegExp(command) }).click();
    await expect(dialog).toBeVisible();

    await page.goto(`${path}?dialog=add&keep=1`);
    await expect(dialog).toBeVisible();
    // The provider dialog stays open until its options are loaded.
    await expect(async () => {
      await page.keyboard.press('Escape');
      await expect(dialog).toHaveCount(0, { timeout: 500 });
    }).toPass();
    await expect(page).toHaveURL(new RegExp(`${path}\\?keep=1$`));
  });

  test(`does not open ${title} by address for viewers`, async ({ page }) => {
    await mockWorkspace(page, { role: 'VIEWER' });
    await page.goto(`${path}?dialog=add`);
    await expect(page).not.toHaveURL(/dialog=/);
    await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });
}

const addActionNames = [
  {
    language: 'English',
    names: {
      'Add notification channel': ['Add notification channel', 'Add channel'],
      'Add provider account': ['Add provider account', 'add provider'],
      'Add repository': ['Add repository', 'Add repositories', 'add repo'],
    },
    search: 'Search',
  },
  {
    language: 'Deutsch',
    names: {
      'Anbieter-Konto hinzufügen': ['Anbieter-Konto hinzufügen', 'Anbieter hinzufügen'],
      'Benachrichtigungskanal hinzufügen': ['Benachrichtigungskanal hinzufügen', 'Kanal hinzufügen'],
      'Repository hinzufügen': ['Repository hinzufügen', 'Repositories hinzufügen'],
    },
    search: 'Suche',
  },
];

for (const { language, names, search } of addActionNames) {
  test(`finds the add actions by the names of their buttons and dialogs in ${language}`, async ({ page }) => {
    await mockWorkspace(page);
    await page.goto('/');
    const { palette: englishPalette, trigger } = searchParts(page);
    await trigger.click();
    await englishPalette.getByRole('option', { name: 'Change language' }).click();
    await englishPalette.getByRole('option', { name: language }).click();
    await page.getByRole('button', { name: search, exact: true }).click();
    const palette = page.getByRole('dialog', { name: search });

    for (const [action, terms] of Object.entries(names)) {
      for (const term of terms) {
        await palette.locator('input').fill(term);
        await expect(palette.getByRole('option'), term).toHaveCount(1);
        await expect(palette.getByRole('option'), term).toContainText(action);
      }
    }
  });
}

test('prepares the add dialogs that open by address', async ({ page }) => {
  await mockWorkspace(page);
  await page.goto('/admin/providers?dialog=add');
  const providerDialog = page.getByRole('dialog', { name: 'Add provider account' });
  await expect(providerDialog.getByRole('button', { name: 'Verify and add provider' })).toBeEnabled();
  await page.goto('/repositories?dialog=add');
  await expect(
    page
      .getByRole('dialog', { name: 'Add repositories' })
      .getByText('Add and enable a provider account before adding a repository.'),
  ).toBeVisible();
});

test('changes the color mode and the language', async ({ page }) => {
  await mockWorkspace(page, { role: 'VIEWER' });
  const requests = await mockSearch(page);
  await page.goto('/');
  const { input, palette, trigger } = searchParts(page);
  await trigger.click();
  await palette.getByRole('option', { name: 'Change color mode' }).click();
  await expect(palette.getByRole('option')).toHaveText(['System', 'Light', 'Dark']);
  await palette.getByRole('option', { name: 'Light' }).click();
  await expect(palette).toHaveCount(0);
  await expect(page.locator('html')).toHaveClass(/light/);

  await trigger.click();
  await input.fill('language');
  await palette.getByRole('option', { name: 'Change language' }).click();
  await expect(palette.getByRole('option')).toHaveCount(8);
  await page.waitForTimeout(400);
  const count = requests.length;
  await page.getByPlaceholder('Change language').fill('Deutsch');
  await expect(palette.getByRole('option')).toHaveCount(1);
  await page.waitForTimeout(400);
  expect(requests).toHaveLength(count);
  await page.keyboard.press('Enter');
  await expect(palette).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Suche', exact: true })).toBeVisible();
});

test('opens the documentation and the shortcuts, and signs out', async ({ context, page }) => {
  await mockWorkspace(page, { role: 'VIEWER' });
  await context.route('https://tobiaswaelde.github.io/**', (route) => route.fulfill({ body: 'Documentation' }));
  await page.goto('/');
  const { palette, trigger } = searchParts(page);
  await trigger.click();
  const documentation = context.waitForEvent('page');
  await palette.getByRole('option', { name: 'Open documentation' }).click();
  await expect(await documentation).toHaveURL('https://tobiaswaelde.github.io/ezrepo/');
  await expect(palette).toHaveCount(0);

  await trigger.click();
  await palette.getByRole('option', { name: /Show keyboard shortcuts/ }).click();
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');

  let finishSignOut: (() => void) | undefined;
  await page.route('**/api/v1/auth/signout', async (route) => {
    await new Promise<void>((resolve) => {
      finishSignOut = resolve;
    });
    await route.fulfill({ status: 204 });
  });
  await page.route('**/api/v1/auth/setup-status', (route) => route.fulfill({ json: { initialized: true } }));
  await trigger.click();
  const signOut = palette.getByRole('option', { name: 'Sign out' });
  await signOut.click();
  await expect(signOut).toHaveAttribute('data-disabled');
  finishSignOut?.();
  await expect(page).toHaveURL(/\/auth\/signin$/);
  await expect(palette).toHaveCount(0);
});

for (const role of ['SYSTEM_ADMIN', 'VIEWER'] as const) {
  test(`shortcut dialog supports menu, focus, keyboard, and themes for ${role}`, async ({ page }, testInfo) => {
    await mockWorkspace(page, { role });
    await page.goto('/');
    const userMenu = page.getByRole('button', { name: /Vera Admin/ });
    const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
    await userMenu.click();
    const menuItem = page.getByRole('menuitem', { name: 'Keyboard shortcuts' });
    await menuItem.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole('row')).toHaveCount(4);
    await expect(dialog.getByText('Open search')).toHaveCount(2);
    const close = dialog.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(close).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(close).toBeFocused();
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('shortcuts-desktop-dark.png') });
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(userMenu).toBeFocused();
    await page.keyboard.press('?');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('?');
    await expect(dialog).not.toBeVisible();
    await expect(userMenu).toBeFocused();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
    });
    await page.keyboard.press('?');
    await expect(dialog).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ animations: 'disabled', path: testInfo.outputPath('shortcuts-mobile-light.png') });
    await close.click();
    await expect(dialog).not.toBeVisible();
    await expect(userMenu).toBeFocused();
  });
}

test('documents and runs Command+K on macOS and slash after navigation', async ({ page }) => {
  await mockWorkspace(page, { role: 'VIEWER' });
  await page.addInitScript(() =>
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' }),
  );
  await page.goto('/');
  const menu = page.getByRole('button', { name: /Vera Admin/ });
  await menu.click();
  await page.getByRole('menuitem', { name: 'Keyboard shortcuts' }).click();
  const dialog = page.getByRole('dialog', { name: 'Keyboard shortcuts' });
  await expect(dialog.getByRole('row').filter({ hasText: '⌘' })).toContainText('Open search');
  await page.keyboard.press('Escape');
  await expect(menu).toBeFocused();
  await page.keyboard.press('Meta+K');
  const palette = page.getByRole('dialog', { name: 'Search' });
  await expect(palette).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Workflow runs' }).click();
  await page.getByRole('link', { name: 'All runs', exact: true }).click();
  await page.getByRole('button', { name: 'Search', exact: true }).focus();
  await page.keyboard.press('/');
  await expect(page.getByPlaceholder('Enter a name, title, or #number')).toBeFocused();
  await page.keyboard.press('Escape');
  await menu.focus();
  await page.keyboard.press('?');
  await expect(dialog).toBeVisible();
});
