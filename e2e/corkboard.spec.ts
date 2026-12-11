import { expect, test } from '@playwright/test';

const card = (page: import('@playwright/test').Page, title: string) => page.getByRole('group', { name: /^Liège centré sur/ }).getByRole('link', { name: new RegExp(`^${title}, `) });

test('open the corkboard from a note, recentre on a neighbour and go one link further', async ({ page }) => {
  await page.goto('/notes/Knowledge/Architecture/CQRS');
  await page.getByRole('link', { name: 'Voir sur le liège' }).click();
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

test('the keyboard recentres, a double click and the centre ticket open the note', async ({ page }) => {
  await page.goto('/corkboard/Knowledge/Architecture/CQRS');
  await card(page, 'Blind spots').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/corkboard/Knowledge/Blind%20spots');

  // Before hydration a double click is two plain link clicks that recentre: retry until the board handles it.
  await expect(async () => {
    await card(page, 'CQRS').dblclick();
    await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS', { timeout: 1500 });
  }).toPass();
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();

  await page.goto('/corkboard/Knowledge/Architecture/Repository');
  await page.getByRole('link', { name: 'Ouvrir la fiche →' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
});

test('the corkboard opens on the most cited note', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le liège' }).click();
  await expect(page).toHaveURL('/corkboard/Knowledge/Architecture/CQRS');
});

test('a note without links has an empty board, an unknown note none', async ({ page }) => {
  await page.goto('/corkboard/Inbox/idea');
  await expect(page.getByText('Aucun lien ne part de cette fiche')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Liège centré sur idea' }).getByRole('link')).toHaveCount(1);
  expect((await page.goto('/corkboard/Nowhere/Missing'))?.status()).toBe(404);
});
