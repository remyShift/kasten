import { expect, test } from '@playwright/test';

test('⌘K finds a note by a word of its body and opens it', async ({ page }) => {
  await page.goto('/');
  await page.keyboard.press('ControlOrMeta+k');
  const input = page.getByRole('combobox', { name: 'Chercher une fiche' });
  await expect(input).toBeFocused();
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
