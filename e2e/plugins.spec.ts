import { expect, test } from '@playwright/test';
import { fr } from '../src/shared/i18n/fr';

// The fixture plugin (test/fixtures/plugins/fixture) is installed and activated by e2e/prepare.mjs,
// on the job search folder (ADR 0031).
const frame = (page: import('@playwright/test').Page) => page.frameLocator('iframe[title="Plugin Fixture plugin"]');
/** The fixture lists its notes once `init` gave it its port: a click before that asks nothing. */
const connected = (page: import('@playwright/test').Page) =>
  expect(frame(page).locator('#notes')).toContainText('Acme');

test('an active plugin gets a tab of its own and lists the notes of its folder', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Fixture' }).click();
  await expect(page).toHaveURL(/\/plugins\/fixture$/);
  await expect(frame(page).locator('#meta')).toHaveText('Fixture · Projects/Job search · fr · hello');
  await expect(frame(page).locator('#notes')).toContainText('Acme - Frontend developer: Applied');
  await expect(frame(page).locator('#notes')).toContainText('Initech - Node developer: Interview');
});

test("the frame cannot fetch, reads nothing outside its folder, and loads Kasten's typefaces", async ({ page }) => {
  await page.goto('/plugins/fixture');
  await connected(page);
  await frame(page).getByRole('button', { name: 'Try fetch' }).click();
  await expect(frame(page).locator('#outcome')).toHaveText('fetch blocked');
  await frame(page).getByRole('button', { name: 'Read outside' }).click();
  await expect(frame(page).locator('#outcome')).toHaveText('readNote 404');
  await expect(frame(page).locator('#fonts')).toHaveText(/^fonts ([1-9]\d*)\/\1$/);
});

test('a note the plugin opens opens in Kasten, a web address in a new tab', async ({ page }) => {
  await page.context().route('https://example.com/**', (route) => route.fulfill({ body: 'job offer' }));
  await page.goto('/plugins/fixture');
  await connected(page);
  // Opened without an opener, so the new tab is the context's, not a popup of the page.
  const opened = page.context().waitForEvent('page');
  await frame(page).getByRole('button', { name: 'Open web' }).click();
  const tab = await opened;
  await tab.waitForLoadState();
  expect(tab.url()).toBe('https://example.com/jobs/acme-frontend');
  await frame(page).getByRole('button', { name: 'Open Acme - Frontend developer' }).click();
  await expect(page).toHaveURL(/\/notes\/Projects\/Job%20search\/Acme%20-%20Frontend%20developer$/);
});

test('a plugin that leaves its page is taken down, and the page it went to gets no port', async ({ page }) => {
  await page.goto('/plugins/fixture');
  await expect(frame(page).locator('#notes')).toContainText('Acme');
  await frame(page).getByRole('button', { name: 'Leave page' }).click();
  await expect(page.getByText(fr.pluginTab.leftPage)).toBeVisible();
  await expect(page.locator('iframe')).toHaveCount(0);
  await page.getByRole('button', { name: fr.pluginTab.reload }).click();
  await expect(frame(page).locator('#notes')).toContainText('Acme');
});

test('the frame fills the window under the header, and follows one that gets shorter, so only the plugin scrolls', async ({
  page,
}) => {
  await page.goto('/plugins/first-api');
  const iframe = page.locator('iframe[title="Plugin First API plugin"]');
  await expect(page.frameLocator('iframe').locator('#meta')).toContainText('API v1');
  const bottom = async () => {
    const box = (await iframe.boundingBox())!;
    return Math.round(box.y + box.height);
  };
  const pageHeight = () => page.evaluate(() => document.documentElement.scrollHeight);
  const { width, height } = page.viewportSize()!;
  await expect.poll(bottom, 'down to the bottom of the window').toBe(height);
  expect(await pageHeight(), 'the page itself does not scroll').toBe(height);

  // A window that only gets shorter leaves the page as tall as the frame holds it.
  const shorter = height - 150;
  await page.setViewportSize({ width, height: shorter });
  await expect.poll(bottom, 'down to the new bottom of the window').toBe(shorter);
  expect(await pageHeight(), 'the page itself still does not scroll').toBe(shorter);
});

test("turning the lamp off mounts a new frame, whose init gives the dark theme's ink", async ({ page }) => {
  const ink = () =>
    frame(page)
      .locator('body')
      .evaluate((body) => getComputedStyle(body).color);
  await page.goto('/plugins/fixture');
  await expect(frame(page).locator('#notes')).toContainText('Acme');
  expect(await ink()).toBe('rgb(29, 26, 22)');
  await page.getByRole('button', { name: fr.header.lampOff }).click();
  await expect.poll(ink).toBe('rgb(248, 248, 242)');
  await expect(frame(page).locator('#notes')).toContainText('Acme');
});

test("a plugin's page opened on its own still runs in an opaque origin, away from Kasten's", async ({ page }) => {
  await page.goto('/plugin-bundles/fixture/index.html');
  expect(await page.evaluate(() => window.origin)).toBe('null');
});

test('the settings list each plugin with its state, and say why one cannot run', async ({ page }) => {
  await page.goto('/settings?tab=plugins');
  const fixture = page.getByRole('region', { name: 'Fixture plugin' });
  await expect(fixture).toContainText(fr.settings.plugins.states.active);
  await expect(fixture.getByLabel('Salutation')).toHaveValue('hello');
  await expect(fixture, 'on API v2, it may write notes').toContainText(fr.settings.plugins.writesNotes);
  await expect(page.getByRole('region', { name: 'First API plugin' })).not.toContainText(
    fr.settings.plugins.writesNotes,
  );
  await expect(page.getByRole('region', { name: 'broken' })).toContainText(
    fr.settings.plugins.reasons['invalid-manifest'],
  );
});

test("the header's settings button comes back to the settings' first tab", async ({ page }) => {
  await page.goto('/settings?tab=plugins');
  const tab = (name: string) => page.getByRole('tab', { name, exact: true });
  await expect(tab(fr.settings.pages.plugins)).toHaveAttribute('aria-selected', 'true');
  await tab(fr.settings.pages.advanced).click();
  await expect(page).toHaveURL('/settings?tab=advanced');
  await page.getByRole('link', { name: 'Réglages' }).click();
  await expect(page).toHaveURL('/settings');
  await expect(tab(fr.settings.pages.general)).toHaveAttribute('aria-selected', 'true');
});

test("the settings' save bar is framed while it floats over the sheet, and bare once at its foot", async ({ page }) => {
  await page.goto('/settings?tab=advanced');
  const frame = page.locator('form .raised');
  // Opaque whatever the frame's opacity: the fields do not show through while it fades.
  await expect(frame.locator('..')).toHaveCSS('background-color', 'rgb(251, 248, 241)');
  await expect(frame).toHaveCSS('opacity', '1');
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(frame).toHaveCSS('opacity', '0');
  await expect(page.getByRole('button', { name: fr.editor.save })).toBeInViewport();
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(frame).toHaveCSS('opacity', '1');
});

test('an unknown plugin tab says so and points to the settings', async ({ page }) => {
  await page.goto('/plugins/nothing-here');
  await expect(page.getByText(fr.pluginTab.notActive)).toBeVisible();
  // A lone `%` the router has already decoded must not reach a bare decodeURIComponent.
  await page.goto('/plugins/%25');
  await expect(page.getByText(fr.pluginTab.notActive)).toBeVisible();
  await expect(page.getByRole('link', { name: fr.pluginTab.toSettings })).toHaveAttribute(
    'href',
    '/settings?tab=plugins',
  );
});
