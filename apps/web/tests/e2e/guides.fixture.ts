import type { Page } from '@playwright/test';

/** Saved result of a guide. */
export interface SavedState {
  key: string;
  status: string;
  version: number;
}

/**
 * Answer requests for guides from memory, like the API would for one user.
 *
 * @param page - Page with the application.
 * @param options - Saved results, the automatic start, and whether the results fail to load.
 * @returns The stored results, which change with the requests.
 */
export async function mockGuides(
  page: Page,
  options: { autoStart?: boolean; fails?: boolean; states?: SavedState[] } = {},
) {
  const guides = { autoStart: options.autoStart ?? true, states: options.states ?? [] };
  await page.route('**/api/v1/auth/me/guides', async (route) => {
    if (options.fails) return route.fulfill({ json: {}, status: 500 });
    const method = route.request().method();
    if (method === 'PATCH') Object.assign(guides, route.request().postDataJSON());
    if (method === 'DELETE') {
      guides.states = [];
      return route.fulfill({ status: 204 });
    }
    return route.fulfill({ json: guides });
  });
  await page.route('**/api/v1/auth/me/guides/*', async (route) => {
    const key = route.request().url().split('/').at(-1)!;
    const state = { key, ...(route.request().postDataJSON() as Omit<SavedState, 'key'>) };
    guides.states = [...guides.states.filter((entry) => entry.key !== key), state];
    return route.fulfill({ json: { ...state, updatedAt: '2026-01-01T00:00:00.000Z' } });
  });
  return guides;
}
