import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// These tests write notes into the e2e vault. They run after every other spec (project `writes`
// in playwright.config.ts), so the counts the other specs check are never shifted by them.
const VAULT = resolve('.cache-e2e/vault');

test('an answer becomes a note in the capture folder once filed', async ({ page }) => {
  await page.goto('/archivist?q=How%20do%20reads%20work%3F');
  await page.getByRole('button', { name: 'Demander' }).click();
  await expect(page.getByRole('article', { name: 'How do reads work?' })).toContainText('See also the repository.');

  await page.getByRole('button', { name: 'En faire une fiche' }).click();
  const title = page.getByLabel('Titre de la fiche');
  const body = page.getByLabel('Contenu de la fiche');
  await expect(title).toHaveValue('How do reads work');
  await expect(body).toHaveValue(/\[\[CQRS\]\]/);
  await title.fill('Reads, filed by the archivist');
  // A plain body: the other tests count the links to the fixture notes.
  await body.fill('Reads go through their own model.');
  await page.getByRole('button', { name: 'Classer' }).click();

  const filed = page.getByRole('status');
  await expect(filed).toContainText('Fiche classée : Inbox/Reads, filed by the archivist.md');
  expect(readFileSync(`${VAULT}/Inbox/Reads, filed by the archivist.md`, 'utf8')).toBe('Reads go through their own model.');

  await filed.getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reads, filed by the archivist' })).toBeVisible();
});

test('drafts are refused from another site, without a usable title, and never outside the vault', async ({ request }) => {
  const evil = await request.post('/api/drafts', { headers: { origin: 'https://evil.example' }, data: { title: 'Planted', body: 'x' } });
  expect(evil.status()).toBe(403);
  expect(existsSync(`${VAULT}/Inbox/Planted.md`)).toBe(false);
  const asked = await request.post('/api/archivist', { headers: { origin: 'https://evil.example' }, data: { question: 'q', mode: 'claude' } });
  expect(asked.status()).toBe(403);

  expect((await request.post('/api/drafts', { data: { title: ' ?? ', body: 'x' } })).status()).toBe(400);
  expect((await request.post('/api/drafts', { data: { title: '../../escape', body: 'x' } })).status()).toBe(201);
  expect(existsSync(`${VAULT}/Inbox/escape.md`)).toBe(true);
  expect((await request.post('/api/archivist', { data: { question: 'q', mode: 'local' } })).status()).toBe(400);
});
