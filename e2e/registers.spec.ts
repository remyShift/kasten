import { expect, test } from '@playwright/test';

test('the registers count the vault and their lists lead to notes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Les registres' }).click();
  await expect(page).toHaveURL('/registers');
  await expect(page.getByText('6 fiches · 30 mots · 3 liens entre fiches')).toBeVisible();

  const drawers = page.getByRole('region', { name: 'REGISTRE DES TIROIRS' });
  await expect(drawers.getByRole('row', { name: /Knowledge 3 22/ })).toBeVisible();

  const missing = page.getByRole('region', { name: 'FICHES À CRÉER' });
  await expect(missing.getByText('Event sourcing')).toBeVisible();
  await expect(missing.getByText('demandée par 2 fiches')).toBeVisible();
  await expect(missing.getByRole('link')).toHaveCount(0);

  // The e2e vault is a fresh copy outside git: its notes count as touched in the month the suite runs.
  const activity = page.getByRole('region', { name: 'REGISTRE DES PASSAGES' });
  await expect(activity.getByRole('row', { name: /^\p{L}+ \d{4} \d+$/u })).not.toHaveCount(0);
  await expect(activity.getByText('Aucun passage enregistré.')).toHaveCount(0);

  await expect(page.getByRole('region', { name: 'DAILIES TENUES' }).getByRole('row', { name: /juin 2026 1/ })).toBeVisible();
  await expect(page.getByRole('region', { name: 'SANS RENVOI · 4' }).getByRole('link', { name: 'Blind spots' })).toBeVisible();

  await page.getByRole('region', { name: 'ORPHELINES · 3' }).getByRole('link', { name: 'idea' }).click();
  await expect(page).toHaveURL('/notes/Inbox/idea');
  await expect(page.getByRole('heading', { level: 1, name: 'idea' })).toBeVisible();

  await page.goto('/registers');
  await page.getByRole('region', { name: 'LES PLUS CITÉES' }).getByRole('link', { name: 'CQRS' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');
});
