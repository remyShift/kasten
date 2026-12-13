import { expect, test } from '@playwright/test';

test('browse the drawer down to a note, follow its wikilinks and backlinks', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le tiroir' }).click();
  await expect(page).toHaveURL('/drawer');

  await page
    .getByRole('navigation', { name: 'Tiroirs' })
    .getByRole('link', { name: /Knowledge/ })
    .click();
  await expect(page).toHaveURL('/drawer/Knowledge');
  await page.getByRole('link', { name: /Architecture/ }).click();
  // Pressed on its 4px coloured left edge, the note sinks into its shadow and still opens.
  const note = (await page.getByRole('link', { name: 'CQRS', exact: true }).boundingBox())!;
  await page.mouse.move(note.x + 1, note.y + note.height / 2);
  await page.mouse.down();
  await page.mouse.up();

  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le tiroir' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('#ddd')).toBeVisible();
  await expect(page.getByRole('img', { name: 'diagram.png' })).toHaveAttribute(
    'src',
    '/api/vault-file?path=Images%2Fdiagram.png',
  );

  await page.getByRole('article').getByRole('link', { name: 'Repository' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
  await page.getByRole('article').getByRole('link', { name: 'CQRS', exact: true }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');

  // A backlink to a note with a space in its name.
  await expect(page.getByText(/RENVOIS · 2 fiches/)).toBeVisible();
  await page.getByRole('complementary').getByRole('link', { name: 'Blind spots' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Blind%20spots');
  await expect(page.getByRole('heading', { level: 1, name: 'Blind spots' })).toBeVisible();
});

test('a Dataview block is a card that sends to Obsidian, its query folded', async ({ page }) => {
  await page.goto('/notes/Projects/Website/Website');
  const card = page.getByRole('complementary', { name: 'Requête Dataview' });
  await expect(card).toContainText('le plugin Dataview d’Obsidian qui le calcule');
  await expect(card.getByRole('link', { name: 'Ouvrir dans Obsidian ↗' })).toHaveAttribute(
    'href',
    /^obsidian:\/\/open\?vault=[^&]+&file=Projects%2FWebsite%2FWebsite$/,
  );
  const query = card.getByText('FROM "Projects/Website"');
  await expect(query).toBeHidden();
  await card.getByText('Voir la requête').click();
  await expect(query).toBeVisible();
});

test('a bad URL is a 404 or a client error, never a server error', async ({ page }) => {
  for (const url of [
    '/notes/Nowhere/Missing',
    '/drawer/Nowhere',
    '/corkboard/Nowhere/Missing',
    '/notes/..%2F..%2Fetc%2Fpasswd',
  ]) {
    expect((await page.goto(url))?.status(), url).toBe(404);
  }
  for (const url of [
    '/notes/Knowledge/%%',
    '/drawer/%%',
    '/corkboard/Knowledge/%%',
    '/notes/a%E0%A4%A',
    '/drawer/a%E0%A4%A',
    '/corkboard/a%E0%A4%A',
  ]) {
    const status = (await page.goto(url))?.status() ?? 0;
    expect([400, 404], `${url} answered ${status}`).toContain(status);
  }
});
