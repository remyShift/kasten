import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Run by playwright.first-run.config.ts: the server started without a config file (ADR 0023).
const out = resolve('.cache-e2e-first-run');
const configPath = `${out}/home/.config/kasten/config.json`;
const vaultDir = `${out}/vault`;

const vaultDialog = (page: Page) => page.getByRole('dialog', { name: 'Où range-t-on tes fiches ?' });

test('a first run asks for the vault on any page, cannot be dismissed, then opens on the vault without a restart', async ({
  page,
}) => {
  await page.goto('/drawer');
  const dialog = vaultDialog(page);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText(`je le crée ici, ${configPath}`);
  const field = dialog.getByLabel('Dossier du vault');
  await expect(field).toBeFocused();
  expect((await page.request.get('/api/search?q=cqrs')).status()).toBe(503);

  // Neither Escape, twice, nor a click outside closes it; Tab never leaves it for the page below.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.mouse.click(5, 5);
  await expect(dialog).toBeVisible();
  for (let press = 0; press < 4; press++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.closest('header') === null)).toBe(true);
  }

  // A folder Obsidian never opened is refused, on the field.
  await field.fill(out);
  await dialog.getByRole('button', { name: 'Ouvrir le tiroir' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/n'a pas de \.obsidian/);
  await expect(field).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('link', { name: 'Knowledge' })).toHaveCount(0);

  await field.fill(vaultDir);
  await dialog.getByRole('button', { name: 'Ouvrir le tiroir' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/drawer$/);
  await expect(page.getByText('15 fiches, classées.')).toBeVisible();
  // The format its notes write dates in goes in with it (ADR 0048).
  expect(JSON.parse(readFileSync(configPath, 'utf8'))).toEqual({ vaultDir, dateFormat: 'YYYY-MM-DD' });
  expect((await page.request.get('/api/search?q=cqrs')).status()).toBe(200);

  // The desk is there, and the dialog does not come back.
  await page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Le bureau' }).click();
  await expect(page.getByRole('link', { name: 'CQRS', exact: true })).toBeVisible();
  await page.reload();
  await expect(vaultDialog(page)).toHaveCount(0);
});
