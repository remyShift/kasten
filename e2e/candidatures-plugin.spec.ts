import { expect, test, type Locator, type Page } from '@playwright/test';

// The job search plugin (plugins/candidatures), built by `pnpm e2e` and activated by e2e/prepare.mjs on the
// folder the pinned tab "Job search" shows: until the pinned tab's views leave the core, both must show the
// same thing (ADR 0031).
const plugin = (page: Page) => page.frameLocator('iframe[title="Plugin Candidatures"]');

/**
 * The first opening of the plugin on a cold `next dev` compiles its tab page, its bundle route and the
 * API route of its first request, one after the other: on a loaded CI runner that takes longer than an
 * assertion's default wait.
 */
const FIRST_OPENING_MS = 30_000;

/** The plugin has its port and has read its folder. */
const shown = (page: Page) =>
  expect(plugin(page).locator('main').getByRole('heading', { name: 'Candidatures' })).toBeVisible({
    timeout: FIRST_OPENING_MS,
  });

/** Each day of a view: its heading and, in order, the title of each task or entry under it. */
function days(main: Locator) {
  return main.locator('section').evaluateAll((sections) =>
    sections.map((section) => ({
      day: section.querySelector('h2')?.textContent?.trim(),
      lines: [...section.querySelectorAll('li')].map((item) => item.textContent?.replace(/\s+/g, ' ').trim()),
    })),
  );
}

/** The view under the view links, its whitespace folded. */
const viewText = async (main: Locator) => (await main.locator('nav + div').innerText()).replace(/\s+/g, ' ').trim();

const counts = (main: Locator) =>
  main.getByRole('list', { name: 'Tâches par statut' }).getByRole('listitem').allTextContents();

test('the plugin shows the arrivals and the counts the pinned tab shows', async ({ page }) => {
  await page.goto('/pinned/job-search');
  const pinned = { days: await days(page.locator('main')), counts: await counts(page.locator('main')) };
  await page.goto('/');
  await page.getByRole('link', { name: 'Candidatures' }).click();
  await shown(page);
  const frame = plugin(page).locator('main');
  await expect(plugin(page).locator('html'), 'read aloud in the reader’s language').toHaveAttribute('lang', 'fr');
  expect(pinned.days.length).toBeGreaterThan(0);
  expect(await days(frame)).toEqual(pinned.days);
  expect(await counts(frame)).toEqual(pinned.counts);
});

test('the plugin shows the history and the follow-ups the pinned tab shows', async ({ page }) => {
  await page.goto('/pinned/job-search?view=history');
  const history = await days(page.locator('main'));
  await page.goto('/pinned/job-search?view=followUps');
  const followUps = await viewText(page.locator('main'));

  await page.goto('/plugins/candidatures');
  await shown(page);
  const frame = plugin(page).locator('main');
  await frame.getByRole('button', { name: 'Historique' }).click();
  await expect(frame.getByRole('button', { name: 'Historique' })).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByRole('button', { name: 'Par jour d’arrivée' })).toHaveAttribute('aria-pressed', 'false');
  expect(await days(frame)).toEqual(history);
  await frame.getByRole('button', { name: /À relancer/ }).click();
  expect(followUps).toContain('Acme - Frontend developer');
  expect(await viewText(frame)).toBe(followUps);
});

test("a task's note opens in Kasten, and its offer's address in a new tab", async ({ page }) => {
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: 'job offer' }));
  await page.goto('/plugins/candidatures');
  await shown(page);
  const frame = plugin(page);
  const opened = page.context().waitForEvent('page');
  await frame.getByRole('link', { name: 'link ↗' }).first().click();
  const tab = await opened;
  await tab.waitForLoadState();
  expect(tab.url()).toMatch(/^https:\/\/example\.com\/jobs\//);
  await frame.getByRole('link', { name: 'Acme - Frontend developer' }).click();
  await expect(page).toHaveURL(/\/notes\/Projects\/Job%20search\/Acme%20-%20Frontend%20developer$/);
});

test('the plugin fills the screen under the header, with one scroll of its own, its title where the pinned tab has it', async ({
  page,
}) => {
  await page.goto('/pinned/job-search');
  const pinnedTitle = await page.locator('main h1').boundingBox();

  await page.goto('/plugins/candidatures');
  await shown(page);
  const frame = await page.locator('iframe[title="Plugin Candidatures"]').boundingBox();
  const viewport = page.viewportSize()!;
  expect(frame!.y + frame!.height, 'down to the bottom of the window').toBeCloseTo(viewport.height, 0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight), 'the page itself does not scroll').toBe(
    viewport.height,
  );
  // Already in the page's coordinates: Playwright places an element of a frame in its page.
  const pluginTitle = await plugin(page).locator('main h1').boundingBox();
  expect(pluginTitle!.y, 'no padding added to the page’s own').toBeCloseTo(pinnedTitle!.y, 0);
});

test('the frame follows a window that gets shorter, which the page alone would not notice', async ({ page }) => {
  await page.goto('/plugins/candidatures');
  await shown(page);
  const { width, height } = page.viewportSize()!;
  const shorter = height - 150;
  await page.setViewportSize({ width, height: shorter });
  const frame = page.locator('iframe[title="Plugin Candidatures"]');
  await expect
    .poll(async () => {
      const box = await frame.boundingBox();
      return Math.round(box!.y + box!.height);
    }, 'down to the new bottom of the window')
    .toBe(shorter);
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight),
    'the page itself still does not scroll',
  ).toBe(shorter);
});
