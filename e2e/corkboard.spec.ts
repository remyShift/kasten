import { expect, test } from '@playwright/test';

const card = (page: import('@playwright/test').Page, title: string) => page.getByRole('group', { name: /^Liège centré sur/ }).getByRole('link', { name: new RegExp(`^${title}, `) });
/** Waits until React owns the card, so clicks reach the board's handlers instead of following the plain link. */
const hydrated = (link: import('@playwright/test').Locator) =>
  expect.poll(() => link.evaluate((element) => Object.keys(element).some((key) => key.startsWith('__reactProps')))).toBe(true);

test('the corkboard opens on the most cited note, recentres on a neighbour and goes one link further', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le liège' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS');
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le liège' })).toHaveAttribute('aria-current', 'page');
  await expect(card(page, 'CQRS')).toHaveAttribute('aria-current', 'page');
  await expect(card(page, 'Repository')).toBeVisible();
  await expect(card(page, 'Blind spots')).toBeVisible();
  await expect(page.getByText('K · Knowledge')).toBeVisible();

  await card(page, 'Repository').click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository');
  await expect(page.getByRole('heading', { level: 1, name: 'Repository' })).toBeVisible();
  await expect(card(page, 'Blind spots')).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Profondeur' }).getByRole('link', { name: 'Liens des liens' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository?depth=2');
  await expect(card(page, 'Blind spots')).toBeVisible();
  await expect(card(page, 'Blind spots')).toHaveAttribute('href', '/corkboard/Knowledge/Blind%20spots?depth=2');
});

test('the keyboard recentres, a double click and the centre ticket open the note, and a note leads back to the board', async ({ page }) => {
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  await hydrated(card(page, 'Blind spots'));
  await card(page, 'Blind spots').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/corkboard/Knowledge/Blind%20spots');

  // One double click once the new board is React's: a retry would restart a navigation a slow dev
  // server is still compiling, and a double click before hydration is two plain link clicks.
  await hydrated(card(page, 'CQRS'));
  await card(page, 'CQRS').dblclick();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS', { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();

  await page.goto('/corkboard/Knowledge/Architecture/Repository');
  await page.getByRole('link', { name: 'Ouvrir la fiche →' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
  await page.getByRole('link', { name: 'Voir sur le liège' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository');
});

test('a note without links has an empty board', async ({ page }) => {
  await page.goto('/corkboard/Inbox/idea');
  await expect(page.getByText('Aucun lien ne part de cette fiche')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Liège centré sur idea' }).getByRole('link')).toHaveCount(1);
});

test('a slow double click, as the OS allows, opens the note without recentring first', async ({ page }) => {
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  const repository = card(page, 'Repository');
  await hydrated(repository);
  await repository.hover();
  // A recentre asks the server for the card's board, even when the note's navigation then replaces it
  // before it shows: watching that request sees a recentre whatever the runner's speed.
  const recentres: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/corkboard/Knowledge/Architecture/Repository') recentres.push(request.url());
  });

  // Two presses 300 ms apart, the second one counted as a double click, as the OS reports a slow
  // double click. The mouse is driven directly: locator clicks run their checks before each press,
  // which on a slow runner stretched the gap past the board's wait.
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(300);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository', { timeout: 15_000 });
  expect(recentres).toEqual([]);
});
