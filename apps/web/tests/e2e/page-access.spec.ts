import { expect, test } from '@playwright/test';

import { restrictedPages } from '../../app/util/access';
import { mockWorkspace } from './workspace.fixture';

const administratorPages = Object.keys(restrictedPages).filter((path) => restrictedPages[path] === 'SYSTEM_ADMIN');

for (const role of ['VIEWER', 'MANAGER']) {
  for (const path of administratorPages) {
    test(`redirects the role ${role} from ${path} to the dashboard`, async ({ page }) => {
      await mockWorkspace(page, { role });
      const requests: string[] = [];
      page.on('request', (request) => requests.push(new URL(request.url()).pathname));

      await page.goto(path);

      await expect(page).toHaveURL('/');
      await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
      expect(requests.filter((request) => /\/api\/v1\/(?:users|provider-accounts)(?:\/|$)/.test(request))).toEqual([]);
    });
  }
}

for (const [path, title] of [
  ['/admin/providers', 'Provider accounts'],
  ['/admin/users', 'Users'],
] as const) {
  test(`opens ${path} for system administrators`, async ({ page }) => {
    await mockWorkspace(page);
    await page.goto(path);

    await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
    await expect(page).toHaveURL(path);
  });
}
