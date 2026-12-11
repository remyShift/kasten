import { expect, test } from '@playwright/test';

test('browse the drawer down to a note and follow a wikilink', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le tiroir' }).click();
  await expect(page).toHaveURL('/drawer');

  await page.getByRole('navigation', { name: 'Tiroirs' }).getByRole('link', { name: /Knowledge/ }).click();
  await expect(page).toHaveURL('/drawer/Knowledge');
  await page.getByRole('link', { name: /Architecture/ }).click();
  await page.getByRole('link', { name: 'CQRS', exact: true }).click();

  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le tiroir' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByText('#ddd')).toBeVisible();
  await expect(page.getByRole('img', { name: 'diagram.png' })).toHaveAttribute('src', '/api/vault-file?path=Images%2Fdiagram.png');

  await page.locator('article').getByRole('link', { name: 'Repository' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
  await expect(page.getByRole('link', { name: 'CQRS', exact: true }).first()).toBeVisible();
});

test('a note with spaces in its name opens from its URL and lists its backlinks', async ({ page }) => {
  await page.goto('/notes/Knowledge/Architecture/CQRS');
  await expect(page.getByText(/RENVOIS · 2 fiches/)).toBeVisible();
  await page.getByRole('complementary').getByRole('link', { name: 'Blind spots' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Blind%20spots');
  await expect(page.getByRole('heading', { level: 1, name: 'Blind spots' })).toBeVisible();
});

test('vault files are served read-only and never outside the vault', async ({ request }) => {
  expect((await request.get('/api/vault-file?path=Images%2Fdiagram.png')).status()).toBe(200);
  expect((await request.get('/api/vault-file?path=..%2Fconfig.json')).status()).toBe(404);
  expect((await request.get('/api/vault-file?path=Knowledge%2FArchitecture%2FCQRS.md')).status()).toBe(404);
});

test('unknown notes and folders are 404', async ({ page }) => {
  expect((await page.goto('/notes/Nowhere/Missing'))?.status()).toBe(404);
  expect((await page.goto('/drawer/Nowhere'))?.status()).toBe(404);
  expect((await page.goto('/notes/..%2F..%2Fetc%2Fpasswd'))?.status()).toBe(404);
});

test('a malformed path is a client error, never a server error', async ({ page }) => {
  for (const url of ['/notes/Knowledge/%%', '/drawer/%%', '/corkboard/Knowledge/%%', '/notes/a%E0%A4%A', '/drawer/a%E0%A4%A', '/corkboard/a%E0%A4%A']) {
    const status = (await page.goto(url))?.status() ?? 0;
    expect([400, 404], `${url} answered ${status}`).toContain(status);
  }
});
