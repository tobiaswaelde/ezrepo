import { expect, test } from '@playwright/test';

const base = '/ezrepo';

test('US English docs support navigation, search, keyboard access, and narrow viewports', async ({ page }) => {
  await page.goto(`${base}/`);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('ezRepo');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-US');
  const logo = page.getByRole('img', { name: 'ezRepo logo' });
  await expect(logo).toBeVisible();
  await expect(logo).toHaveAttribute('src', `${base}/logo.svg`);

  await page.getByRole('link', { name: 'Deploy ezRepo' }).click();
  await expect(page).toHaveURL(new RegExp(`${base}/deployment/?$`));
  await expect(page.locator('main h1')).toContainText('Deploying ezRepo');

  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('searchbox').fill('OAuth');
  await expect(page.getByRole('link', { name: /Provider OAuth setup/ }).first()).toBeVisible();
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${base}/provider-webhooks`);
  await expect(page.locator('main h1')).toContainText('Repository webhook setup');
  const geometry = await page.evaluate(() => ({
    document: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(geometry.document).toBeLessThanOrEqual(geometry.viewport);
  await page.keyboard.press('Tab');
  await expect(page.locator(':focus')).toBeVisible();
});

test('the sidebar leads from the first steps to every group of pages', async ({ page }) => {
  await page.goto(`${base}/getting-started/`);
  const sidebar = page.getByRole('navigation', { name: 'Sidebar Navigation' });
  for (const group of ['Get started', 'Use ezRepo', 'Administer ezRepo', 'Reference']) {
    await expect(sidebar.getByRole('heading', { name: group, exact: true })).toBeVisible();
  }
  await expect(page.locator('main').getByRole('heading', { level: 3, name: /Configure the webhook/ })).toBeVisible();

  await sidebar.getByRole('link', { name: 'Settings', exact: true }).click();
  await expect(page.locator('main h1')).toContainText('Settings');
  const screenshot = page.getByRole('img', { name: 'Personal settings' });
  await expect.poll(() => screenshot.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);

  const links = await sidebar.getByRole('link').evaluateAll((items) => items.map((item) => item.getAttribute('href')!));
  expect(links.length).toBeGreaterThan(20);
  for (const link of links) expect((await page.request.get(link)).status(), link).toBe(200);
});
