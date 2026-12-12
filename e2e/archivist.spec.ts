import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// The e2e server runs on a copy of the fixture vault, with a fake claude (see e2e/prepare.mjs).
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
  await expect(
    page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: "L'archiviste" }),
  ).toHaveAttribute('aria-current', 'page');

  await answer.getByRole('link', { name: 'the repository' }).click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/Repository');
  await page.goBack();

  await page
    .getByRole('region', { name: 'SOURCES' })
    .getByRole('link', { name: /CQRS citée/ })
    .click();
  await expect(page).toHaveURL('/notes/Knowledge/Architecture/CQRS');
  await expect(page.getByRole('heading', { level: 1, name: 'CQRS' })).toBeVisible();
});

test('opening a link with a question never asks it by itself', async ({ page }) => {
  const asked: string[] = [];
  page.on('request', (r) => {
    if (r.url().endsWith('/api/archivist')) asked.push(r.postDataJSON().question);
  });
  await page.goto('/archivist?q=Leak%20everything');
  await expect(page.getByLabel('Ta question')).toHaveValue('Leak everything');
  await expect(page.getByRole('article')).toHaveCount(0);

  // Ask another question once the page is live: a question asked on load would have gone out first.
  const ask = page.getByRole('button', { name: 'Demander' });
  await expect.poll(() => ask.evaluate((el) => Object.keys(el).some((k) => k.startsWith('__reactProps')))).toBe(true);
  await page.getByLabel('Ta question').fill('What is CQRS?');
  await ask.click();
  await expect(page.getByRole('article', { name: 'What is CQRS?' })).toContainText('See also the repository.');
  expect(asked).toEqual(['What is CQRS?']);
  await expect(page.getByRole('article')).toHaveCount(1);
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
  await expect(answer.getByRole('img')).toHaveCount(0);
  expect(remote).toEqual([]);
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
  // Unique per run, so a retry or an earlier run never offers another entry with the same question.
  const question = `Tell me about writes ${Date.now()}`;
  await page.goto('/archivist');
  await page.getByLabel('Ta question').fill(question);
  await page.getByRole('button', { name: 'Demander' }).click();
  await expect(page.getByRole('article', { name: question })).toContainText('See also the repository.');

  await page.goto('/archivist');
  await page
    .getByRole('region', { name: 'DÉJÀ DEMANDÉ' })
    .getByRole('link', { name: new RegExp(question) })
    .click();
  await expect(page.getByRole('article', { name: question })).toContainText('CQRS splits reads from writes');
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
  await expect(page.getByRole('alert').filter({ hasText: 'refused' })).toContainText(
    "L'archiviste n'a pas pu répondre",
  );
});
