import { expect, test } from '@playwright/test';

test('the desk shows the fixture vault', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('TIROIR 01 · TEST')).toBeVisible();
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
