import { expect, test } from '@playwright/test';

// A pinned tab is a drawer of its folder (ADR 0031): its notes and subfolders, nothing above it. The
// views of a job search are a plugin's now, Tracking, in the registry's repository (ADR 0036).

test('a pinned folder gets a tab of its own, its notes listed as in a drawer', async ({ page }) => {
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Rubriques' })
    .getByRole('link', { name: 'Job search', exact: true })
    .click();
  await expect(page).toHaveURL('/pinned/job-search');
  await expect(page.getByRole('heading', { level: 1, name: 'Job search' })).toBeVisible();
  await expect(page.getByText('DOSSIER · Projects/Job search')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Tiroirs' }), 'not one of the cabinet’s drawers').toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Vues' }), 'no job search views left in the core').toHaveCount(0);

  const notes = page.getByRole('main').getByRole('listitem');
  await expect(notes).toHaveText([
    'Acme - Frontend developer',
    'Globex - Fullstack engineer',
    'Initech - Node developer',
    'Job search',
  ]);
  await notes.getByRole('link', { name: 'Acme - Frontend developer' }).click();
  await expect(page).toHaveURL(/\/notes\/Projects\/Job%20search\/Acme%20-%20Frontend%20developer$/);
});

test('a pinned folder with no note yet says so, and an unknown tab is not found', async ({ page }) => {
  await page.goto('/pinned/reading-list');
  await expect(page.getByRole('heading', { level: 1, name: 'Reading list' })).toBeVisible();
  await expect(page.getByText('Le dossier Reading n’a encore aucune fiche.')).toBeVisible();

  const response = await page.goto('/pinned/nope');
  expect(response?.status()).toBe(404);
});

test('a pinned tab opens nothing above its folder', async ({ page }) => {
  const response = await page.goto('/pinned/notes-only/..');
  expect(response?.status() === 404 || page.url().endsWith('/pinned/notes-only')).toBe(true);
  const outside = await page.goto('/pinned/notes-only/%2E%2E/%2E%2E/Projects');
  expect(outside?.status()).toBe(404);
});
