import { expect, test, type Locator, type Page } from '@playwright/test';

test('the desk shows the fixture vault', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('KASTEN · TEST')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le bureau' }),
  ).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('12 ORPHELINES')).toBeVisible();
  await expect(page.getByRole('link', { name: 'CQRS', exact: true })).toHaveAttribute(
    'href',
    '/notes/Knowledge/Architecture/CQRS',
  );
  await expect(page.getByText('Pas encore commencé')).toBeVisible();
  await expect(page.getByText('SCHEDULED', { exact: true })).toBeVisible();
});

test('the desk is a bento: the question sits level with the daily, the loan card with the orphans to file', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const card = (label: string) => page.locator('section').filter({ hasText: label });
  await expectLevel([page.locator('form[action="/archivist"]'), card('DAILY ·')]);
  await expectLevel([card('FICHE DE PRÊT'), card('À CLASSER')]);
});

test('the lamp switches to the dark theme and remembers it', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Éteindre la lampe' }).click();
  await expect(page.getByRole('button', { name: 'Allumer la lampe' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Allumer la lampe' })).toBeVisible();
});

test('a button pressed on its top left corner still gets the click, though it sinks into its shadow', async ({
  page,
}) => {
  await page.goto('/');
  await pressCorner(page, page.getByRole('button', { name: 'Éteindre la lampe' }));
  await expect(page.getByRole('button', { name: 'Allumer la lampe' })).toBeVisible();

  await pressCorner(page, page.getByRole('button', { name: '+ nouvelle fiche' }));
  await expect(page.getByRole('dialog', { name: 'Nouvelle fiche' })).toBeVisible();
});

/** Hovers, presses and releases the mouse one pixel inside the element's top left corner. */
async function pressCorner(page: Page, target: Locator) {
  const box = await target.boundingBox();
  if (!box) throw new Error('the target is not on screen');
  await page.mouse.move(box.x + 1, box.y + 1);
  await page.mouse.down();
  await page.mouse.up();
}

/** The cards sit on one line and their bottom edges meet the same rule. */
async function expectLevel(cards: Locator[]) {
  const boxes = await Promise.all(cards.map(async (card) => card.boundingBox()));
  const tops = boxes.map((box) => Math.round(box?.y ?? -1));
  const bottoms = boxes.map((box) => Math.round((box?.y ?? 0) + (box?.height ?? 0)));
  expect(new Set(tops).size, `tops ${tops.join(', ')}`).toBe(1);
  expect(new Set(bottoms).size, `bottoms ${bottoms.join(', ')}`).toBe(1);
}
