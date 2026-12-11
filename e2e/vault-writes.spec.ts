import { expect, test } from '@playwright/test';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// These tests write notes into the e2e vault. They run after every other spec (project `writes`
// in playwright.config.ts), so the counts the other specs check are never shifted by them.
const VAULT = resolve('.cache-e2e/vault');
/** What the fixture's capture template (Templates/Capture.md) renders to, before the captured text. */
const CAPTURE_TEMPLATE = String.raw`---\ncreated: \d{4}-\d{2}-\d{2} \d{2}:\d{2}\ntype: fleeting\n---\n\n`;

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
  expect(readFileSync(`${VAULT}/Inbox/Reads, filed by the archivist.md`, 'utf8')).toMatch(new RegExp(`^${CAPTURE_TEMPLATE}Reads go through their own model\\.$`));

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

test('a capture from the header lands in the capture folder after the capture template', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ nouvelle fiche' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle fiche' });
  await dialog.getByLabel('Titre').fill('Captured from the header');
  await dialog.getByLabel('Texte').fill('Three lines are enough.');
  await andRefresh(page, () => dialog.getByRole('button', { name: 'Classer' }).click());

  await expect(dialog.getByRole('status')).toContainText('Fiche classée : Inbox/Captured from the header.md');
  expect(readFileSync(`${VAULT}/Inbox/Captured from the header.md`, 'utf8')).toMatch(new RegExp(`^${CAPTURE_TEMPLATE}Three lines are enough\\.$`));
  await dialog.getByRole('link', { name: 'Inbox/Captured from the header.md' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Captured from the header' })).toBeVisible();
});

test("today's daily note is created from its template, then reopened without a duplicate", async ({ page }) => {
  // The e2e config: folder Journal (Periodic Notes), path format YYYY/MMMM/DD-MM-YYYY, English month names.
  const today = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const month = today.toLocaleString('en-US', { month: 'long' });
  const name = `${pad(today.getDate())}-${pad(today.getMonth() + 1)}-${today.getFullYear()}`;
  const folder = `${VAULT}/Journal/${today.getFullYear()}/${month}`;

  await page.goto('/');
  await page.getByRole('button', { name: 'Daily du jour' }).click();
  await expect(page.getByRole('heading', { level: 1, name }).first()).toBeVisible();
  // Daily notes semantics: `{{date}}` in the fixture's daily template is the note's own name.
  expect(readFileSync(`${folder}/${name}.md`, 'utf8')).toBe(`# ${name}\n`);

  writeFileSync(`${folder}/${name}.md`, '# Started in Obsidian\n');
  await page.goto('/');
  await page.getByRole('button', { name: 'Daily du jour' }).click();
  await expect(page.getByRole('heading', { level: 1, name }).first()).toBeVisible();
  await expect(page.getByRole('article')).toContainText('Started in Obsidian');
  expect(readdirSync(folder).filter((f) => f.toLowerCase() === `${name}.md`)).toEqual([`${name}.md`]);
});

async function captureForEdit(request: import('@playwright/test').APIRequestContext, title: string): Promise<string> {
  const response = await request.post('/api/capture', { data: { title, text: 'Before the edit.' } });
  expect(response.status()).toBe(201);
  return ((await response.json()) as { href: string }).href;
}

/**
 * Runs an action that saves then refreshes the page, and waits until the refreshed page has fully
 * arrived: closing the page mid-stream makes the dev server log a stream error.
 */
async function andRefresh(page: import('@playwright/test').Page, action: () => Promise<void>) {
  const refreshed = page.waitForResponse((r) => r.request().method() === 'GET' && r.request().headers()['rsc'] === '1');
  await action();
  await (await refreshed).finished();
}

async function replaceText(page: import('@playwright/test').Page, text: string) {
  const editor = page.getByRole('textbox', { name: 'Markdown de la fiche' });
  await expect(editor).toContainText('Before the edit.');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+a');
  await page.keyboard.type(text);
}

test('an edit made in the app is saved to disk', async ({ page, request }) => {
  await page.goto(await captureForEdit(request, 'Edited in the app'));
  await page.getByRole('button', { name: 'Modifier' }).click();
  await replaceText(page, 'After the edit.');
  await andRefresh(page, () => page.keyboard.press('ControlOrMeta+s'));

  await expect(page.getByRole('textbox', { name: 'Markdown de la fiche' })).toHaveCount(0);
  await expect(page.getByRole('article')).toContainText('After the edit.');
  expect(readFileSync(`${VAULT}/Inbox/Edited in the app.md`, 'utf8')).toBe('After the edit.');
});

test('an edit is refused when the note changed on disk meanwhile, and the disk content can be reloaded', async ({ page, context, request }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto(await captureForEdit(request, 'Changed under the editor'));
  await page.getByRole('button', { name: 'Modifier' }).click();
  await replaceText(page, 'My version.');

  const file = `${VAULT}/Inbox/Changed under the editor.md`;
  writeFileSync(file, 'Their version.');
  await page.getByRole('button', { name: 'Enregistrer' }).click();

  const alert = page.getByRole('alert').filter({ hasText: 'La fiche a changé sur le disque' });
  await expect(alert).toBeVisible();
  expect(readFileSync(file, 'utf8')).toBe('Their version.');

  await alert.getByRole('button', { name: 'Copier mon texte' }).click();
  await expect(alert.getByRole('status')).toHaveText('Texte copié.');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('My version.');

  await alert.getByRole('button', { name: 'Recharger' }).click();
  const editor = page.getByRole('textbox', { name: 'Markdown de la fiche' });
  await expect(editor).toHaveText('Their version.');
  await expect(alert).toHaveCount(0);

  await andRefresh(page, () => page.getByRole('button', { name: 'Enregistrer' }).click());
  await expect(page.getByRole('article')).toContainText('Their version.');
  await expect(editor).toHaveCount(0);
  expect(readFileSync(file, 'utf8')).toBe('Their version.');
});

test('a note with Windows line breaks keeps them, saved unchanged or edited', async ({ page, request }) => {
  const href = await captureForEdit(request, 'Windows line breaks');
  const file = `${VAULT}/Inbox/Windows line breaks.md`;
  const original = '---\r\ntags: [windows]\r\n---\r\nFirst line\r\nSecond line\r\n';
  writeFileSync(file, original);
  await page.goto(href);
  await expect(page.getByRole('article')).toContainText('Second line');
  const editor = page.getByRole('textbox', { name: 'Markdown de la fiche' });

  await page.getByRole('button', { name: 'Modifier' }).click();
  await expect(editor).toContainText('Second line');
  await andRefresh(page, () => page.getByRole('button', { name: 'Enregistrer' }).click());
  await expect(editor).toHaveCount(0);
  expect(readFileSync(file).equals(Buffer.from(original))).toBe(true);

  await page.getByRole('button', { name: 'Modifier' }).click();
  await expect(editor).toContainText('Second line');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Third line');
  await page.keyboard.press('Enter');
  await andRefresh(page, () => page.getByRole('button', { name: 'Enregistrer' }).click());
  await expect(page.getByRole('article')).toContainText('Third line');
  expect(readFileSync(file, 'utf8')).toBe(`${original}Third line\r\n`);
});

test('a note that is not UTF-8 text is not opened for editing', async ({ page, request }) => {
  const href = await captureForEdit(request, 'Not UTF-8');
  const file = `${VAULT}/Inbox/Not UTF-8.md`;
  const bytes = Buffer.from([0x4f, 0x6c, 0xe9, 0x0a]);
  writeFileSync(file, bytes);
  await page.goto(href);
  await page.getByRole('button', { name: 'Modifier' }).click();
  await expect(page.getByRole('alert').filter({ hasText: "n'est pas du texte UTF-8" })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Markdown de la fiche' })).toHaveCount(0);
  expect(readFileSync(file).equals(bytes)).toBe(true);
});

test('edits and captures are refused from another site and outside the vault', async ({ request }) => {
  const evil = { origin: 'https://evil.example' };
  expect((await request.post('/api/capture', { headers: evil, data: { title: 'Planted', text: 'x' } })).status()).toBe(403);
  expect((await request.post('/api/daily/today', { headers: evil })).status()).toBe(403);
  const read = await request.get('/api/notes?path=Inbox%2Fidea.md');
  const { version } = (await read.json()) as { version: string };
  expect((await request.put('/api/notes?path=Inbox%2Fidea.md', { headers: evil, data: { body: 'x', version } })).status()).toBe(403);
  expect((await request.put('/api/notes?path=..%2Fconfig.md', { data: { body: 'x', version } })).status()).toBe(400);
  expect(existsSync(`${VAULT}/Inbox/Planted.md`)).toBe(false);
});

test('a long title stays inside its card on the corkboard', async ({ page, request }) => {
  const title = 'Wide Wandering Waterfalls of Wonderfully Wordy Memorable Headlines Without End';
  const response = await request.post('/api/capture', { data: { title, text: 'Long.' } });
  expect(response.status()).toBe(201);
  const href = ((await response.json()) as { href: string }).href;
  await page.goto(href.replace(/^\/notes\//, '/corkboard/'));

  const card = page.getByRole('group', { name: /^Liège centré sur/ }).getByRole('link', { name: new RegExp(`^${title}, `) });
  await expect(card).toBeVisible();
  const overflow = await card.evaluate((a) => {
    const paper = a.querySelector('rect')!.getBoundingClientRect();
    return [...a.querySelectorAll('text, foreignObject, foreignObject *')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.left < paper.left - 0.5 || r.right > paper.right + 0.5 || r.top < paper.top - 0.5 || r.bottom > paper.bottom + 0.5)
      .map((r) => `${r.left}-${r.right} x ${r.top}-${r.bottom} outside ${paper.left}-${paper.right} x ${paper.top}-${paper.bottom}`);
  });
  expect(overflow).toEqual([]);
});

test('a note opens from a URL in decomposed Unicode, as macOS may write it', async ({ page, request }) => {
  const response = await request.post('/api/capture', { data: { title: 'Café crème', text: 'Accents.' } });
  expect(response.status()).toBe(201);
  const decomposed = (path: string) => `/${path}/Inbox/${encodeURIComponent('Café crème'.normalize('NFD'))}`;
  for (const route of ['notes', 'corkboard']) {
    expect((await page.goto(decomposed(route)))?.status(), route).toBe(200);
    await expect(page.getByRole('heading', { level: 1, name: 'Café crème' })).toBeVisible();
  }
  expect((await page.goto(`/drawer/${encodeURIComponent('Inbox'.normalize('NFD'))}`))?.status()).toBe(200);
});

test('a long missing note name leaves its count whole inside the registers card', async ({ page, request }) => {
  const missing = 'Long Lists of Lingering Ledger Lines Leaning Past the Lovely Little Card Edge';
  const response = await request.post('/api/capture', { data: { title: 'Asks for a long note', text: `[[${missing}]]` } });
  expect(response.status()).toBe(201);
  await page.goto('/registers');

  const register = page.getByRole('region', { name: 'FICHES À CRÉER' });
  const row = register.getByRole('listitem').filter({ hasText: missing.slice(0, 20) });
  await expect(row).toBeVisible();
  const overflow = await register.evaluate((card) => {
    const box = card.getBoundingClientRect();
    return [...card.querySelectorAll('li > *')]
      .map((el) => el.getBoundingClientRect())
      .filter((r) => r.right > box.right + 0.5)
      .map((r) => `${r.left}-${r.right} outside ${box.left}-${box.right}`);
  });
  expect(overflow).toEqual([]);
  await expect(row.getByText('demandée par 1 fiche')).toBeVisible();
});
