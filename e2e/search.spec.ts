import { expect, test } from '@playwright/test';

test('⌘K or the search button finds a note by a word of its body, the arrows pick it and Enter opens it', async ({
  page,
}) => {
  await page.goto('/');
  const dialog = page.getByRole('dialog', { name: 'Chercher une fiche' });
  const input = dialog.getByRole('combobox', { name: 'Chercher une fiche' });
  // The shortcut listener exists once the page is hydrated: retry the key press until it is.
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+k');
    await expect(input).toBeFocused({ timeout: 500 });
  }).toPass();
  await input.fill('zzzz');
  await expect(dialog.getByText('Rien trouvé.')).toBeVisible();

  // "writ" is in the body of two notes: the arrows move the selection, Escape closes.
  await input.fill('writ');
  const options = dialog.getByRole('option');
  await expect(options).toHaveCount(2);
  await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
  await input.press('ArrowDown');
  await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
  await expect(options.nth(0)).toHaveAttribute('aria-selected', 'false');
  await input.press('ArrowUp');
  await expect(options.nth(0)).toHaveAttribute('aria-selected', 'true');
  await input.press('Escape');
  await expect(dialog).toBeHidden();

  await page.getByRole('button', { name: /Cherche une fiche/ }).click();
  await expect(input).toHaveValue('');
  await input.fill('writ');
  const blindSpots = dialog.getByRole('option', { name: /Blind spots/ });
  await expect(blindSpots).toBeVisible();
  const rank = (await options.allTextContents()).findIndex((text) => text.includes('Blind spots'));
  for (let i = 0; i < rank; i++) await input.press('ArrowDown');
  await expect(blindSpots).toHaveAttribute('aria-selected', 'true');
  await input.press('Enter');
  await expect(page).toHaveURL('/notes/Knowledge/Blind%20spots');
});
