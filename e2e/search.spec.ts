import { expect, test } from '@playwright/test';

test('⌘K finds a note by a word of its body and opens it', async ({ page }) => {
  await page.goto('/');
  const input = page.getByRole('combobox', { name: 'Chercher une fiche' });
  // The shortcut listener exists once the page is hydrated: retry the key press until it is.
  await expect(async () => {
    await page.keyboard.press('ControlOrMeta+k');
    await expect(input).toBeFocused({ timeout: 500 });
  }).toPass();
  await input.fill('writ');
  await expect(page.getByRole('option', { name: /Blind spots/ })).toBeVisible();
  await input.press('Enter');
  await expect(page).toHaveURL('/notes/Knowledge/Blind%20spots');
});

test('the search button opens the same dialog', async ({ page }) => {
  await page.goto('/drawer');
  await page.getByRole('button', { name: /Cherche une fiche/ }).click();
  await page.getByRole('combobox', { name: 'Chercher une fiche' }).fill('zzzz');
  await expect(page.getByText('Rien trouvé.')).toBeVisible();
});
