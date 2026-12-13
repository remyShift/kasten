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
