import { expect, test, type Locator } from '@playwright/test';

test('the registers count the vault and their lists lead to notes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Les registres' }).click();
  await expect(page).toHaveURL('/registers');
  await expect(page.getByRole('heading', { level: 1, name: 'Les registres' })).toBeVisible();

  const figures = page.getByRole('region', { name: 'En chiffres' });
  await expect(figures.getByRole('group', { name: 'Fiches' })).toContainText('15');
  await expect(figures.getByRole('group', { name: 'Mots' })).toContainText('95');
  await expect(figures.getByRole('group', { name: 'Liens' })).toContainText('3');
  await expect(figures.getByRole('group', { name: 'Orphelines' })).toContainText('12');
  await expect(figures.getByRole('group', { name: 'Sans renvoi' })).toContainText('13');

  // The e2e vault is a fresh copy outside git: its notes count as touched the day the suite runs.
  const calendar = page.getByRole('region', { name: /TAMPON DATEUR/ });
  await expect(calendar.getByRole('img', { name: /Calendrier d’activité/ })).toBeVisible();

  const drawers = page.getByRole('region', { name: 'Inventaire par tiroir' });
  await expect(drawers.getByRole('row', { name: /K · Knowledge 3 22/ })).toBeVisible();

  const missing = page.getByRole('region', { name: 'FICHES À CRÉER' });
  await expect(missing.getByText('Event sourcing')).toBeVisible();
  await expect(missing.getByText('demandée par 2 fiches')).toBeVisible();
  await expect(missing.getByRole('link')).toHaveCount(0);

  await expect(
    page.getByRole('region', { name: 'DAILIES TENUES' }).getByRole('row', { name: /juin 2026 1/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'SANS RENVOI · 13' }).getByRole('link', { name: 'Blind spots' }),
  ).toBeVisible();

  await page.getByRole('region', { name: 'ORPHELINES · 12' }).getByRole('link', { name: 'idea' }).click();
  await expect(page).toHaveURL('/notes/Inbox/idea');
  await expect(page.getByRole('heading', { level: 1, name: 'idea' })).toBeVisible();

  await page.goto('/registers');
  await page.getByRole('region', { name: 'Les plus citées' }).getByRole('link', { name: 'CQRS' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');
});

test('the registers are a bento: the cards of a line end level, leaving no hole under a short one', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/registers');
  await expectLevel([
    page.getByRole('region', { name: 'Inventaire par tiroir' }),
    page.getByRole('region', { name: 'Les plus citées' }),
  ]);
  await expectLevel([
    page.getByRole('region', { name: 'ÉTAT DES LIENS' }),
    page.getByRole('region', { name: 'RECORDS' }),
    page.getByRole('region', { name: 'DAILIES TENUES' }),
  ]);
  await expectLevel([
    page.getByRole('region', { name: 'ORPHELINES · 12' }),
    page.getByRole('region', { name: 'SANS RENVOI · 13' }),
    page.getByRole('region', { name: 'FICHES À CRÉER' }),
  ]);
});

/** The cards sit on one line and their bottom edges meet the same rule. */
async function expectLevel(cards: Locator[]) {
  const boxes = await Promise.all(cards.map(async (card) => card.boundingBox()));
  const tops = boxes.map((box) => Math.round(box?.y ?? -1));
  const bottoms = boxes.map((box) => Math.round((box?.y ?? 0) + (box?.height ?? 0)));
  expect(new Set(tops).size, `tops ${tops.join(', ')}`).toBe(1);
  expect(new Set(bottoms).size, `bottoms ${bottoms.join(', ')}`).toBe(1);
}
