import { expect, test, type Locator, type Page } from '@playwright/test';

// The job search plugin (plugins/candidatures), built by `pnpm e2e` and activated by e2e/prepare.mjs on the
// fixture's job search folder (ADR 0031). Day labels carry a year only outside the current one, and a
// follow-up's days depend on today: they are matched, not spelled out.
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

test('the plugin shows the offers of its folder by the day they arrived, and counts them by status', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Candidatures' }).click();
  await shown(page);
  const frame = plugin(page).locator('main');
  await expect(plugin(page).locator('html'), 'read aloud in the reader’s language').toHaveAttribute('lang', 'fr');
  const arrivals = await days(frame);
  expect(arrivals.map(({ day }) => day)).toEqual([
    expect.stringMatching(/^jeudi 10 décembre( 2026)? · 1 arrivée$/),
    expect.stringMatching(/^mardi 8 décembre( 2026)? · 1 arrivée$/),
    expect.stringMatching(/^mardi 1 décembre( 2026)? · 1 arrivée$/),
  ]);
  expect(arrivals.map(({ lines }) => lines[0])).toEqual([
    expect.stringContaining('Globex - Fullstack engineer'),
    expect.stringContaining('Acme - Frontend developer'),
    expect.stringContaining('Initech - Node developer'),
  ]);
  expect(await counts(frame)).toEqual(['Found : 1', 'Applied : 1', 'Followed up : 0', 'Interview : 1', 'Rejected : 0']);
});

test('the plugin shows every status change day by day, and the offers due for a follow-up', async ({ page }) => {
  await page.goto('/plugins/candidatures');
  await shown(page);
  const frame = plugin(page).locator('main');
  await frame.getByRole('button', { name: 'Historique' }).click();
  await expect(frame.getByRole('button', { name: 'Historique' })).toHaveAttribute('aria-pressed', 'true');
  await expect(frame.getByRole('button', { name: 'Par jour d’arrivée' })).toHaveAttribute('aria-pressed', 'false');
  expect((await days(frame)).map(({ lines }) => lines)).toEqual([
    ['Interview : Initech - Node developer'],
    ['Found : Globex - Fullstack engineer'],
    ['Applied : Acme - Frontend developer', 'Followed up : Initech - Node developer'],
    ['Found : Acme - Frontend developer'],
    ['Applied : Initech - Node developer'],
    ['Found : Initech - Node developer'],
  ]);
  await frame.getByRole('button', { name: /À relancer/ }).click();
  const followUps = await viewText(frame);
  expect(followUps).toContain('« Applied » : relance au bout de 2 jours');
  expect(followUps).toContain('Acme - Frontend developer');
  expect(followUps).toMatch(/\d+ jours en « Applied » · depuis le mercredi 9 décembre/);
  expect(followUps).not.toContain('Initech');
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
