import { expect, test, type Locator, type Page } from '@playwright/test';

const card = (page: Page, title: string) =>
  page.getByRole('group', { name: /^Graphe centré sur/ }).getByRole('link', { name: new RegExp(`^${title}, `) });
/** Waits until React owns the card, so clicks reach the board's handlers instead of following the plain link. */
const hydrated = (link: Locator) =>
  expect
    .poll(() => link.evaluate((element) => Object.keys(element).some((key) => key.startsWith('__reactProps'))))
    .toBe(true);

test('the corkboard opens on the most cited note, recentres on a neighbour and goes one link further', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Graphe' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS');
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Graphe' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(card(page, 'CQRS')).toHaveAttribute('aria-current', 'page');
  await expect(card(page, 'Repository')).toBeVisible();
  await expect(card(page, 'Blind spots')).toBeVisible();
  await expect(page.getByText('K · Knowledge')).toBeVisible();

  await card(page, 'Repository').click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository');
  await expect(page.getByRole('heading', { level: 1, name: 'Repository' })).toBeVisible();
  await expect(card(page, 'Blind spots')).toHaveCount(0);

  await page.getByRole('navigation', { name: 'Étendue' }).getByRole('link', { name: 'Élargir' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository?depth=2');
  await expect(page.getByRole('navigation', { name: 'Étendue' }).getByText('Liens des liens')).toBeVisible();
  await expect(card(page, 'Blind spots')).toBeVisible();
  await expect(card(page, 'Blind spots')).toHaveAttribute('href', '/corkboard/Knowledge/Blind%20spots?depth=2');
});

test('links reach the whole vault once they reach no further note, and the folders climb to it too', async ({
  page,
}) => {
  const reach = page.getByRole('navigation', { name: 'Étendue' });
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  await reach.getByRole('link', { name: 'Élargir' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS?depth=all');
  await expect(reach.getByText('Le vault entier')).toBeVisible();
  await expect(card(page, 'idea')).toBeVisible();
  await expect(reach.getByRole('button', { name: 'Tout le vault' })).toBeDisabled();

  await page.getByRole('navigation', { name: 'Tirer les fils' }).getByRole('link', { name: 'Par dossiers' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS?by=folders');
  await expect(reach.getByText('Le dossier Knowledge/Architecture')).toBeVisible();
  await expect(card(page, 'Repository')).toBeVisible();
  await expect(card(page, 'Blind spots')).toHaveCount(0);

  await reach.getByRole('link', { name: 'Élargir' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS?by=folders&depth=2');
  await expect(reach.getByText('Le dossier Knowledge')).toBeVisible();
  await expect(card(page, 'Blind spots')).toBeVisible();
  await expect(card(page, 'idea')).toHaveCount(0);

  await reach.getByRole('link', { name: 'Tout le vault' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS?by=folders&depth=all');
  await expect(card(page, 'idea')).toBeVisible();
  await reach.getByRole('link', { name: 'Resserrer' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS?by=folders&depth=2');
});

test('the board zooms, slides under the hand and fits again, and a card still recentres after a drag', async ({
  page,
}) => {
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  const board = page.getByRole('group', { name: 'Graphe centré sur CQRS' });
  await hydrated(card(page, 'Repository'));
  // Fitted to the screen once the page has measured it: the server draws for a screen it cannot see.
  await expect.poll(() => viewBox(board).then((box) => box.height)).not.toBe(560);
  const fitted = await viewBox(board);

  await page.getByRole('button', { name: 'Approcher' }).click();
  await expect.poll(() => viewBox(board).then((box) => box.width)).toBeLessThan(fitted.width);
  const zoomed = await viewBox(board);

  const frame = (await board.boundingBox())!;
  await page.mouse.move(frame.x + 40, frame.y + 40);
  await page.mouse.down();
  await page.mouse.move(frame.x + 240, frame.y + 140, { steps: 6 });
  await page.mouse.up();
  await expect.poll(() => viewBox(board).then((box) => box.x)).toBeLessThan(zoomed.x);
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS');

  await board.focus();
  await page.keyboard.press('0');
  await expect.poll(() => viewBox(board)).toEqual(fitted);
  await page.keyboard.press('-');
  await expect.poll(() => viewBox(board).then((box) => box.width)).toBeGreaterThan(fitted.width);

  await page.getByRole('button', { name: 'Voir tout le graphe' }).click();
  await card(page, 'Repository').click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository');
});

test('the keyboard recentres, a double click and the centre ticket open the note, and a note leads back to the board', async ({
  page,
}) => {
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  await hydrated(card(page, 'Blind spots'));
  await card(page, 'Blind spots').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/corkboard/Knowledge/Blind%20spots');

  // One double click, waited on: a retry would restart a navigation a slow dev server is still
  // compiling, which kept CI on this board until the test timed out.
  await card(page, 'CQRS').dblclick();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS', { timeout: 15_000 });
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();

  await page.goto('/corkboard/Knowledge/Architecture/Repository');
  await page.getByRole('link', { name: 'Ouvrir la fiche →' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
  await page.getByRole('link', { name: 'Voir dans le graphe' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository');
});

test('a note without links has an empty board', async ({ page }) => {
  await page.goto('/corkboard/Inbox/idea');
  await expect(page.getByText('Aucun lien ne part de cette fiche')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Graphe centré sur idea' }).getByRole('link')).toHaveCount(1);
});

test('a slow double click, as the OS allows, opens the note without recentring first', async ({ page }) => {
  const recentres = recentresTo(page, '/corkboard/Knowledge/Architecture/Repository');
  await pausedOn(page, 'Repository');

  // The second press, counted as a double click, comes 499 ms after the first: the longest double
  // click an OS reports. The page's clock stands still in between, whatever the runner's speed.
  await page.mouse.down();
  await page.mouse.up();
  await page.clock.runFor(499);
  await page.mouse.down({ clickCount: 2 });
  await page.mouse.up({ clickCount: 2 });
  await page.clock.resume();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository', { timeout: 15_000 });
  expect(recentres).toEqual([]);
});

test('a single click recentres once no double click can follow it', async ({ page }) => {
  const recentres = recentresTo(page, '/corkboard/Knowledge/Architecture/Repository');
  await pausedOn(page, 'Repository');

  await page.mouse.down();
  await page.mouse.up();
  await page.clock.runFor(499);
  expect(recentres).toEqual([]);
  await page.clock.runFor(1);
  await expect.poll(() => recentres.length).toBe(1);
  await page.clock.resume();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/Repository');
});

test('on a narrow page what steers the board sits above it and the drawers under it, beside it on a wider one', async ({
  page,
}) => {
  await page.setViewportSize({ width: 900, height: 900 });
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  const board = page.getByRole('group', { name: 'Graphe centré sur CQRS' });
  const title = page.getByRole('heading', { level: 1, name: 'CQRS' });
  const reach = page.getByRole('navigation', { name: 'Étendue' });
  const drawers = page.getByText('K · Knowledge');
  const hint = page.getByText('Clic : recentrer sur la fiche.');
  expect((await edges(title)).bottom).toBeLessThan((await edges(reach)).top);
  expect((await edges(reach)).bottom).toBeLessThan((await edges(board)).top);
  expect((await edges(drawers)).top).toBeGreaterThan((await edges(board)).bottom);
  await expect(hint).toBeHidden();

  await page.setViewportSize({ width: 901, height: 900 });
  await expect(hint).toBeVisible();
  for (const beside of [title, reach, drawers])
    expect((await edges(beside)).left).toBeGreaterThan((await edges(board)).right);
});

test('the board is as tall as its host says, or most of the window', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  const board = page.getByRole('group', { name: 'Graphe centré sur CQRS' });
  const height = () => edges(board).then(({ top, bottom }) => Math.round(bottom - top));
  expect(await height()).toBe(780);
  await page.addStyleTag({ content: 'main { --board-height: 420px; }' });
  expect(await height()).toBe(420);
});

async function edges(target: Locator) {
  const { x, y, width, height } = (await target.boundingBox())!;
  return { left: x, right: x + width, top: y, bottom: y + height };
}

/**
 * The requests a recentre on this board sends, from now on. A recentre asks the server for the
 * board even when a navigation to the note replaces it before it shows, which the URL alone would
 * miss. Prefetches, which only a production server makes, are left out.
 */
function recentresTo(page: Page, pathname: string): string[] {
  const requests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === pathname && !request.headers()['next-router-prefetch'])
      requests.push(request.url());
  });
  return requests;
}

/**
 * The CQRS board, hydrated, the mouse over a card and the page's clock paused, so the test decides
 * when the board's timers run. The clock is installed before the page loads, as Playwright advises.
 */
async function pausedOn(page: Page, title: string): Promise<void> {
  await page.clock.install();
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  const target = card(page, title);
  await hydrated(target);
  await target.hover();
  await page.clock.pauseAt(Date.now() + 1000);
}

async function viewBox(board: Locator): Promise<{ x: number; y: number; width: number; height: number }> {
  const [left = 0, top = 0, width = 0, height = 0] = ((await board.getAttribute('viewBox')) ?? '')
    .split(' ')
    .map(Number);
  return { x: left, y: top, width, height };
}
