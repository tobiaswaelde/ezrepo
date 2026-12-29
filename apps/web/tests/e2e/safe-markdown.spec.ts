import { expect, type Page, test } from '@playwright/test';

import { createItem, mockInbox } from './inbox.fixture';

/** Description in the format of Dependabot. */
const dependabotBody = `Bumps [@example/toolkit](https://github.test/example/toolkit) from 2.3.1 to 2.4.0.

<details>
<summary>Changelog</summary>
<p><em>Sourced from <a href="https://github.test/example/toolkit/blob/main/CHANGELOG.md">the changelog</a>.</em></p>
<blockquote>
<h2>2.4.0</h2>
<h3>Minor Changes</h3>
<ul>
<li><a href="https://github.test/example/toolkit/pull/12"><code>#12</code></a> Add the <code>retry</code> option.</li>
<li>Support <code>AbortSignal</code> &amp; timeouts.</li>
</ul>
</blockquote>
</details>
<details>
<summary>Commits</summary>
<ul>
<li><a href="https://github.test/example/toolkit/commit/abc1234"><code>abc1234</code></a> Release 2.4.0</li>
</ul>
</details>
<br />

Dependabot will resolve any conflicts with this PR as long as you don't alter it yourself.

---

<details>
<summary>Dependabot commands and options</summary>
<br />

You can trigger Dependabot actions by commenting on this PR:
- \`@dependabot rebase\` will rebase this PR
- \`@dependabot recreate\` will recreate this PR

</details>`;

/** Markup that must not reach the page. */
const unsafeBody = `Safe text

<script>window.compromised = 'script'</script>
<img src="https://images.test/missing.png" onerror="window.compromised = 'onerror'">
<details open ontoggle="window.compromised = 'ontoggle'" class="fixed" id="app" style="position: fixed">
<summary>Unsafe section</summary>
<a href="javascript:window.compromised = 'link'">HTML link</a>
</details>
<iframe src="https://frames.test"></iframe>
<form action="https://forms.test"><input type="password" name="secret"><button>Send</button></form>
<svg><a xlink:href="javascript:alert(1)"><text>Vector</text></a></svg>
<style>body { display: none }</style>

[Markdown link](javascript:window.compromised='markdown') [Data link](data:text/html,unsafe)

- [x] Finished task`;

/** Open a pull request with a description and return the description. */
async function openDescription(page: Page, body: string) {
  const item = createItem('item-41', { kind: 'PULL_REQUEST', title: 'Bump @example/toolkit' });
  item.pullRequest!.body = body;
  await mockInbox(page, [item]);
  await page.route('https://images.test/**', (route) => route.abort());
  await page.goto('/inbox/item-41');
  return page.locator('[data-inbox-details] .safe-markdown').first();
}

for (const width of [360, 768, 1440])
  test(`shows a Dependabot description with collapsed sections at ${width} pixels`, async ({ page }, testInfo) => {
    await page.setViewportSize({ height: 900, width });
    const description = await openDescription(page, dependabotBody);
    await expect(description.getByRole('link', { name: '@example/toolkit' })).toBeVisible();
    await expect(description).not.toContainText(/<\/?(details|summary|blockquote|ul|li|code)/);
    await expect(description.getByText('Release 2.4.0')).toBeHidden();
    await expect(description.getByRole('heading', { name: '2.4.0' })).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath(`description-collapsed-${width}.png`) });

    await description.getByText('Changelog', { exact: true }).click();
    await expect(description.getByRole('heading', { name: '2.4.0' })).toBeVisible();
    await expect(description.getByRole('listitem').filter({ hasText: 'Add the retry option.' })).toBeVisible();
    await expect(description.getByRole('link', { name: '#12' })).toHaveAttribute(
      'href',
      'https://github.test/example/toolkit/pull/12',
    );
    await expect(description.getByText('Release 2.4.0')).toBeHidden();
    await page.screenshot({ path: testInfo.outputPath(`description-expanded-${width}.png`) });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });

test('expands each section with the keyboard', async ({ page }) => {
  const description = await openDescription(page, dependabotBody);
  await description.locator('summary', { hasText: 'Commits' }).focus();
  await page.keyboard.press('Enter');
  await expect(description.getByText('Release 2.4.0')).toBeVisible();
  await expect(description.getByRole('heading', { name: '2.4.0' })).toBeHidden();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Tab');
  await expect(description.locator('summary', { hasText: 'Dependabot commands' })).toBeFocused();
  await page.keyboard.press('Space');
  await expect(description.getByText('@dependabot rebase')).toBeVisible();
});

test.describe('touch', () => {
  test.use({ hasTouch: true, viewport: { height: 780, width: 360 } });

  test('expands and collapses a section', async ({ page }) => {
    const description = await openDescription(page, dependabotBody);
    const section = description.locator('summary', { hasText: 'Dependabot commands' });
    expect((await section.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await section.tap();
    await expect(description.getByText('@dependabot rebase')).toBeVisible();
    await section.tap();
    await expect(description.getByText('@dependabot rebase')).toBeHidden();
  });
});

test('removes unsafe markup and links', async ({ page }) => {
  const description = await openDescription(page, unsafeBody);
  await expect(description.getByText('Safe text')).toBeVisible();
  await expect(description.locator('button, form, iframe, script, style, svg')).toHaveCount(0);
  await description.locator('summary').click();
  for (const text of ['HTML link', 'Markdown link', 'Data link']) {
    await expect(description.getByText(text)).toBeVisible();
    await expect(description.getByText(text)).not.toHaveAttribute('href');
  }
  expect(
    await description.evaluate((element) =>
      [...element.querySelectorAll('*')].flatMap((child) =>
        child.getAttributeNames().filter((name) => /^on|^(?:class|id|name|style)$/.test(name)),
      ),
    ),
  ).toEqual([]);
  for (const input of await description.locator('input').all()) {
    await expect(input).toHaveAttribute('type', 'checkbox');
    await expect(input).toBeDisabled();
  }
  await expect(description.locator('li input')).toBeChecked();
  expect(await page.evaluate(() => (window as { compromised?: string }).compromised)).toBeUndefined();
});
