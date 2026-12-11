import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The e2e server runs on a copy of the fixture vault, with a fake claude (see e2e/prepare.mjs).
const VAULT = resolve('.cache-e2e/vault');
const PIDS = resolve('.cache-e2e/fake-claude.pids');

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

test('a question asked on the desk is answered on the archivist page, with its sources', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Pose ta question, je fouille le tiroir.').fill('What is CQRS?');
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL(/\/archivist\?q=/);
  await expect(page.getByLabel('Ta question')).toHaveValue('What is CQRS?');
  await expect(page.getByLabel('Ta question')).toBeFocused();
  await page.getByRole('button', { name: 'Demander' }).click();
  const answer = page.getByRole('article', { name: 'What is CQRS?' });
  await expect(answer).toContainText('CQRS splits reads from writes');
  await expect(answer).toContainText('See also the repository.');
  await expect(page).toHaveURL(/\/archivist\?h=\d+/);

  const sources = page.getByRole('region', { name: 'SOURCES' });
  await expect(sources.getByRole('link', { name: /CQRS citée/ })).toBeVisible();
  await expect(sources.getByRole('link', { name: /Repository citée/ })).toBeVisible();
  await expect(sources.getByRole('link', { name: /Blind spots consultée/ })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: "L'archiviste" })).toHaveAttribute('aria-current', 'page');

  await answer.getByRole('link', { name: 'the repository' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
  await page.goBack();

  await page.getByRole('region', { name: 'SOURCES' }).getByRole('link', { name: /CQRS citée/ }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();
});

test('opening a link with a question never asks it by itself', async ({ page }) => {
  let asked = false;
  page.on('request', (r) => {
    if (r.url().endsWith('/api/archivist')) asked = true;
  });
  await page.goto('/archivist?q=Leak%20everything');
  await expect(page.getByLabel('Ta question')).toHaveValue('Leak everything');
  await page.waitForTimeout(1000);
  expect(asked).toBe(false);
  await expect(page.getByRole('article')).toHaveCount(0);
});

test('an image in an answer is not loaded unless the vault serves it', async ({ page }) => {
  const remote: string[] = [];
  page.on('request', (r) => {
    if (r.url().includes('attacker.example')) remote.push(r.url());
  });
  await page.goto('/archivist');
  await page.getByLabel('Ta question').fill('FAKE_IMAGE');
  await page.getByRole('button', { name: 'Demander' }).click();
  const answer = page.getByRole('article', { name: 'FAKE_IMAGE' });
  await expect(answer).toContainText('the vault said');
  await expect(answer.locator('img')).toHaveCount(0);
  expect(remote).toEqual([]);
});

test('no page can be framed by another site', async ({ request }) => {
  for (const path of ['/', '/archivist', '/notes/Knowledge/Architecture/CQRS']) {
    const response = await request.get(path);
    expect(response.headers()['x-frame-options']).toBe('DENY');
    expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
  }
});

test('vault files keep their sandbox and cannot be framed either', async ({ request }) => {
  const response = await request.get('/api/vault-file?path=Images/diagram.png');
  expect(response.status()).toBe(200);
  const csp = response.headers()['content-security-policy'];
  expect(csp).toContain('sandbox');
  expect(csp).toContain("default-src 'none'");
  expect(csp).toContain("frame-ancestors 'none'");
  expect(response.headers()['x-frame-options']).toBe('DENY');
});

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

test('a draft never replaces an existing note', async ({ page }) => {
  await page.goto('/archivist?q=What%20is%20CQRS%3F');
  await page.getByRole('button', { name: 'Demander' }).click();
  await expect(page.getByRole('article', { name: 'What is CQRS?' })).toContainText('See also the repository.');
  await page.getByRole('button', { name: 'En faire une fiche' }).click();
  await page.getByLabel('Titre de la fiche').fill('idea');
  await page.getByRole('button', { name: 'Classer' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'fiche' })).toHaveText('Une fiche porte déjà ce nom. Change le titre.');
  expect(readFileSync(`${VAULT}/Inbox/idea.md`, 'utf8')).toBe('An idea.\n');
});

test('search mode lists the notes found without a model', async ({ page }) => {
  await page.goto('/archivist');
  await page.getByLabel('Ta question').fill('aggregates');
  await page.getByRole('radio', { name: 'Recherche seule' }).check();
  await page.getByRole('button', { name: 'Demander' }).click();
  const answer = page.getByRole('article', { name: 'aggregates' });
  await expect(answer).toContainText('voici les fiches trouvées');
  await expect(answer.getByRole('link', { name: 'Repository' })).toBeVisible();
  await expect(answer).toContainText('Access to aggregates.');
});

test('the history rereads a past answer', async ({ page }) => {
  await page.goto('/archivist');
  await page.getByLabel('Ta question').fill('Tell me about writes');
  await page.getByRole('button', { name: 'Demander' }).click();
  await expect(page.getByRole('article', { name: 'Tell me about writes' })).toContainText('See also the repository.');

  await page.goto('/archivist');
  await page.getByRole('region', { name: 'DÉJÀ DEMANDÉ' }).getByRole('link', { name: /Tell me about writes/ }).first().click();
  await expect(page.getByRole('article', { name: 'Tell me about writes' })).toContainText('CQRS splits reads from writes');
});

test('stopping a question stops claude', async ({ page }) => {
  await page.goto('/archivist');
  await page.getByLabel('Ta question').fill('FAKE_SLOW please');
  await page.getByRole('button', { name: 'Demander' }).click();
  const answer = page.getByRole('article', { name: 'FAKE_SLOW please' });
  await expect(answer).toContainText('CQRS splits reads');
  const pid = Number(readFileSync(PIDS, 'utf8').trim().split('\n').at(-1));
  expect(alive(pid)).toBe(true);
  await page.getByRole('button', { name: 'Arrêter' }).click();
  await expect(answer).toContainText('Question abandonnée.');
  await expect.poll(() => alive(pid)).toBe(false);
});

test('a failing model is reported', async ({ page }) => {
  await page.goto('/archivist');
  await page.getByLabel('Ta question').fill('FAKE_ERROR');
  await page.getByRole('button', { name: 'Demander' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'refused' })).toContainText("L'archiviste n'a pas pu répondre");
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
