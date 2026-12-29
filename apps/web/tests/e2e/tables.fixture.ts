import { expect, type Locator, type Page, type Route } from '@playwright/test';

/** Row of a mocked resource. Keys with a dot are not supported. */
export type TableRow = Record<string, unknown> & { id: string };

/** Mocked resource with paging and groups. */
export interface TableMock {
  /** Decide for each request whether it fails. */
  fail?: (url: URL) => boolean;
  /** Names of related records by field. */
  labels?: Record<string, Record<string, string>>;
  /** Requested addresses in the order of their arrival. */
  requests: URL[];
  rows: TableRow[];
}

/** Check whether a row matches the conditions that tables use for groups and simple filters. */
function matches(row: TableRow, where: unknown): boolean {
  if (!where || typeof where !== 'object') return true;
  return Object.entries(where).every(([key, condition]) => {
    if (key === 'AND') return (condition as unknown[]).every((entry) => matches(row, entry));
    if (key === 'OR') {
      const entries = condition as unknown[];
      return entries.length === 0 || entries.some((entry) => matches(row, entry));
    }
    if (!(key in row)) return true;
    if (!condition || typeof condition !== 'object') return row[key] === condition;
    if ('equals' in condition) return row[key] === condition.equals;
    if ('in' in condition) return (condition.in as unknown[]).includes(row[key]);
    return true;
  });
}

/** Answer a list or grouping request like the API. */
function answer(mock: TableMock, url: URL): object {
  const query = url.searchParams;
  const rows = mock.rows.filter((row) => matches(row, JSON.parse(query.get('where') || '{}')));
  if (!url.pathname.endsWith('/group-by')) {
    const page = Number(query.get('page') ?? 1);
    const perPage = Number(query.get('perPage') ?? 25);
    return {
      items: rows.slice((page - 1) * perPage, page * perPage),
      meta: { itemCount: rows.length, page, pageCount: Math.ceil(rows.length / perPage), perPage },
    };
  }
  const field = query.get('by[0]') ?? '';
  const counts = new Map<unknown, number>();
  for (const row of rows) counts.set(row[field] ?? null, (counts.get(row[field] ?? null) ?? 0) + 1);
  const skip = Number(query.get('skip') ?? 0);
  const items = [...counts]
    .sort(([first], [second]) => String(first).localeCompare(String(second)))
    .slice(skip, skip + Number(query.get('take')))
    .map(([value, count]) => ({ _count: { _all: count }, [field]: value }));
  const labels = mock.labels?.[field];
  return { items, ...(labels ? { labels: { [field]: labels } } : {}) };
}

/** Serve a resource with all functions that tables need. */
export async function mockTable(
  page: Page,
  endpoint: string,
  options: Omit<TableMock, 'requests'>,
): Promise<TableMock> {
  const mock: TableMock = { ...options, requests: [] };
  await page.route(new RegExp(`/api/v1/${endpoint}(?:/group-by)?(?:\\?.*)?$`), async (route: Route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    const url = new URL(route.request().url());
    mock.requests.push(url);
    if (mock.fail?.(url)) return route.fulfill({ json: { message: 'Unavailable', statusCode: 500 }, status: 500 });
    return route.fulfill({ json: answer(mock, url) });
  });
  return mock;
}

/** Connect the page to live updates and return an action that ends a synchronization. */
export async function mockLiveUpdates(page: Page): Promise<() => Promise<void>> {
  let send: ((activity: object | null) => void) | undefined;
  const connected = new Promise<void>((resolve) =>
    page.routeWebSocket(/\/socket\.io\//, (route) => {
      const session = { maxPayload: 1_000_000, pingInterval: 25_000, pingTimeout: 20_000, sid: 'status', upgrades: [] };
      route.send(`0${JSON.stringify(session)}`);
      route.onMessage((message) => {
        const packet = message.toString();
        if (packet === '2') route.send('3');
        if (!packet.startsWith('40/status,')) return;
        route.send('40/status,{"sid":"status-client"}');
        send = (activity) => {
          const snapshot = { activity, runningWorkflowCount: 0, updatedAt: '2026-09-09T08:00:00.000Z' };
          route.send(`42/status,${JSON.stringify(['system-status', snapshot])}`);
        };
        resolve();
      });
    }),
  );
  return async () => {
    await connected;
    send?.({
      kind: 'PROVIDER_SYNC',
      phase: 'FETCHING_WORKFLOWS',
      repositoriesCompleted: 1,
      repositoriesTotal: 4,
      workflowRunsCompleted: null,
      workflowRunsTotal: null,
    });
    await expect(page.getByText('1/4').or(page.getByRole('progressbar')).first()).toBeAttached();
    send?.(null);
  };
}

/** Choose fields in the grouping menu. */
export async function groupBy(page: Page, ...labels: string[]): Promise<void> {
  await page.getByRole('button', { name: 'Group by', exact: true }).click();
  for (const label of labels) {
    await page.getByRole('combobox', { name: 'Select field' }).click();
    await page.getByRole('option', { name: label, exact: true }).click();
    await page.getByRole('button', { name: 'Add grouping' }).click();
  }
  await page.keyboard.press('Escape');
}

/** Switch the table to infinite scroll. */
export async function useInfiniteScroll(page: Page): Promise<void> {
  await page.getByRole('combobox', { name: 'Loading mode' }).click();
  await page.getByRole('option', { name: 'Infinite scroll' }).click();
}

/** Find the button of a group by its name and count. */
export function group(page: Page, name: string, count: number): Locator {
  return page.getByRole('button', { name: `${name}, ${count} ${count === 1 ? 'entry' : 'entries'}`, exact: true });
}

/** Scroll the rows of the page to their end. */
export async function scrollToEnd(page: Page): Promise<void> {
  await page.locator('[data-table] [role="region"]').evaluate((element) => element.scrollTo(0, element.scrollHeight));
}

/** Read the names of all shown rows and check that none is shown twice. */
export async function expectUniqueRows(links: Locator, count: number): Promise<void> {
  await expect(links).toHaveCount(count);
  const names = await links.allInnerTexts();
  expect(new Set(names).size).toBe(count);
}
