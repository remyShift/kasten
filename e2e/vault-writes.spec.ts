import { expect, test } from '@playwright/test';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

// These tests write notes into the e2e vault. They run after every other spec (project `writes`
// in playwright.config.ts), so the counts the other specs check are never shifted by them.
const VAULT = resolve('.cache-e2e/vault');
/** What the fixture's capture template (Templates/Capture.md) renders to, before the captured text. */
const CAPTURE_TEMPLATE = String.raw`---\ncreated: \d{4}-\d{2}-\d{2} \d{2}:\d{2}\ntype: fleeting\n---\n\n`;

test('an answer becomes a note in the capture folder once filed, never over an existing note', async ({ page }) => {
  await page.goto('/archivist?q=How%20do%20reads%20work%3F');
  await page.getByRole('button', { name: 'Demander' }).click();
  await expect(page.getByRole('article', { name: 'How do reads work?' })).toContainText('See also the repository.');

  await page.getByRole('button', { name: 'En faire une fiche' }).click();
  const title = page.getByLabel('Titre de la fiche');
  const body = page.getByLabel('Contenu de la fiche');
  await expect(title).toHaveValue('How do reads work');
  await expect(body).toHaveValue(/\[\[CQRS\]\]/);
  await title.fill('idea');
  await page.getByRole('button', { name: 'Classer' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'fiche' })).toHaveText(
    'Une fiche porte déjà ce nom. Change le titre.',
  );
  expect(readFileSync(`${VAULT}/Inbox/idea.md`, 'utf8')).toBe('An idea.\n');

  await title.fill('Reads, filed by the archivist');
  // A plain body: the other tests count the links to the fixture notes.
  await body.fill('Reads go through their own model.');
  await page.getByRole('button', { name: 'Classer' }).click();

  const filed = page.getByRole('status');
  await expect(filed).toContainText('Fiche classée : Inbox/Reads, filed by the archivist.md');
  expect(readFileSync(`${VAULT}/Inbox/Reads, filed by the archivist.md`, 'utf8')).toMatch(
    new RegExp(`^${CAPTURE_TEMPLATE}Reads go through their own model\\.$`),
  );

  await filed.getByRole('link').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Reads, filed by the archivist' })).toBeVisible();
});

test('a capture from the header lands in the capture folder after the capture template, under a free name', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: '+ nouvelle fiche' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle fiche' });
  await dialog.getByLabel('Titre').fill('idea');
  await dialog.getByLabel('Texte').fill('Three lines are enough.');
  await dialog.getByRole('button', { name: 'Classer' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Une fiche porte déjà ce nom. Change le titre.');
  expect(readFileSync(`${VAULT}/Inbox/idea.md`, 'utf8')).toBe('An idea.\n');

  await dialog.getByLabel('Titre').fill('Captured from the header');
  await andRefresh(page, () => dialog.getByRole('button', { name: 'Classer' }).click());

  await expect(dialog.getByRole('status')).toContainText('Fiche classée : Inbox/Captured from the header.md');
  expect(readFileSync(`${VAULT}/Inbox/Captured from the header.md`, 'utf8')).toMatch(
    new RegExp(`^${CAPTURE_TEMPLATE}Three lines are enough\\.$`),
  );
  await dialog.getByRole('link', { name: 'Inbox/Captured from the header.md' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Captured from the header' })).toBeVisible();
});

test("today's daily note is created from its template, then reopened without a duplicate", async ({ page }) => {
  // The e2e config: folder Journal (Periodic Notes), path format YYYY/MMMM/DD-MM-YYYY, English month names.
  // The server and this process share the clock and time zone: the day is read before and after
  // the click, so a run across midnight accepts either day.
  const pad = (n: number) => String(n).padStart(2, '0');
  const dailyPath = (day: Date) =>
    `Journal/${day.getFullYear()}/${day.toLocaleString('en-US', { month: 'long' })}/${pad(day.getDate())}-${pad(day.getMonth() + 1)}-${day.getFullYear()}`;
  const before = dailyPath(new Date());

  await page.goto('/');
  await page.getByRole('button', { name: 'Daily du jour' }).click();
  await expect(page).toHaveURL(/\/notes\/Journal\//);
  const path = decodeURIComponent(new URL(page.url()).pathname.replace(/^\/notes\//, ''));
  expect([before, dailyPath(new Date())]).toContain(path);
  const name = path.split('/').at(-1)!;
  const file = `${VAULT}/${path}.md`;
  await expect(page.getByRole('heading', { level: 1, name }).first()).toBeVisible();
  // Daily notes semantics: `{{date}}` in the fixture's daily template is the note's own name.
  expect(readFileSync(file, 'utf8')).toBe(`# ${name}\n`);

  writeFileSync(file, '# Started in Obsidian\n');
  await page.goto('/');
  await page.getByRole('button', { name: 'Daily du jour' }).click();
  await expect(page).toHaveURL(`/notes/${path.split('/').map(encodeURIComponent).join('/')}`);
  await expect(page.getByRole('article')).toContainText('Started in Obsidian');
  expect(readdirSync(dirname(file)).filter((f) => f.toLowerCase() === `${name}.md`)).toEqual([`${name}.md`]);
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

test('cancelling an edit leaves the note as it was', async ({ page, request }) => {
  await page.goto(await captureForEdit(request, 'Edit cancelled'));
  const file = `${VAULT}/Inbox/Edit cancelled.md`;
  const before = readFileSync(file, 'utf8');
  await page.getByRole('button', { name: 'Modifier' }).click();
  await replaceText(page, 'Not kept.');
  await page.getByRole('button', { name: 'Annuler' }).click();

  await expect(page.getByRole('textbox', { name: 'Markdown de la fiche' })).toHaveCount(0);
  await expect(page.getByRole('article')).toContainText('Before the edit.');
  await expect(page.getByRole('article')).not.toContainText('Not kept.');
  expect(readFileSync(file, 'utf8')).toBe(before);
});

test('an edit is refused when the note changed on disk meanwhile, and the disk content can be reloaded', async ({
  page,
  context,
  request,
}) => {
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

test('a checkbox ticks its own line on disk, by click or keyboard, and is refused when the note changed (ADR 0024)', async ({
  page,
  request,
}) => {
  const href = await captureForEdit(request, 'Checklist');
  const file = `${VAULT}/Inbox/Checklist.md`;
  const original = '---\ntags: [todo]\n---\n# Todo\n- [ ] buy milk\n\t- [ ] semi-skimmed\n- [x] call Sam\n';
  writeFileSync(file, original);
  await page.goto(href);
  const box = (name: string) => page.getByRole('checkbox', { name, exact: true });

  await andRefresh(page, () => box('semi-skimmed').click());
  await expect(box('semi-skimmed')).toBeChecked();
  expect(readFileSync(file, 'utf8')).toBe(original.replace('\t- [ ]', '\t- [x]'));

  await box('call Sam').focus();
  await andRefresh(page, () => page.keyboard.press('Space'));
  await expect(box('call Sam')).not.toBeChecked();
  expect(readFileSync(file, 'utf8')).toBe(original.replace('\t- [ ]', '\t- [x]').replace('- [x] call', '- [ ] call'));

  const theirs = `${readFileSync(file, 'utf8')}- [ ] added in Obsidian\n`;
  writeFileSync(file, theirs);
  await box('buy milk').click();
  const alert = page.getByRole('alert').filter({ hasText: 'La fiche a changé sur le disque' });
  await expect(alert).toBeVisible();
  await expect(box('buy milk')).not.toBeChecked();
  expect(readFileSync(file, 'utf8')).toBe(theirs);

  await andRefresh(page, () => alert.getByRole('button', { name: 'Recharger' }).click());
  await expect(box('added in Obsidian')).toBeVisible();
  await expect(alert).toHaveCount(0);
  await andRefresh(page, () => box('buy milk').click());
  expect(readFileSync(file, 'utf8')).toBe(theirs.replace('- [ ] buy milk', '- [x] buy milk'));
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

test('writes sent by another site are refused', async ({ request }) => {
  const evil = { origin: 'https://evil.example' };
  const { version } = (await (await request.get('/api/notes?path=Inbox%2Fidea.md')).json()) as { version: string };
  const writes = [
    request.post('/api/capture', { headers: evil, data: { title: 'Planted', text: 'x' } }),
    request.post('/api/drafts', { headers: evil, data: { title: 'Planted', body: 'x' } }),
    request.post('/api/daily/today', { headers: evil }),
    request.put('/api/notes?path=Inbox%2Fidea.md', { headers: evil, data: { body: 'x', version } }),
    request.post('/api/archivist', { headers: evil, data: { question: 'q', mode: 'claude' } }),
    request.post('/api/projects', { headers: evil, data: { name: 'Planted' } }),
    request.patch('/api/projects', {
      headers: evil,
      data: { project: 'Website', set: { columns: ['Planted'] }, expect: { columns: null } },
    }),
    request.post('/api/projects/obsidian-view', { headers: evil, data: { project: 'Website' } }),
    request.post('/api/projects/template', { headers: evil, data: { project: 'Website' } }),
    request.post('/api/projects/general-template', { headers: evil }),
    request.post('/api/tasks', { headers: evil, data: { project: 'Website', title: 'Planted', status: 'To do' } }),
    request.patch('/api/tasks', {
      headers: evil,
      data: { path: 'Projects/Website/Launch.md', set: { status: 'Planted' }, expect: { status: 'Done' } },
    }),
  ];
  for (const response of await Promise.all(writes)) expect(response.status(), response.url()).toBe(403);
  expect(existsSync(`${VAULT}/Inbox/Planted.md`)).toBe(false);
  expect(existsSync(`${VAULT}/Projects/Planted`)).toBe(false);
  expect(existsSync(`${VAULT}/Projects/Task template.md`)).toBe(false);
  expect(existsSync(`${VAULT}/Projects/Website/Planted.md`)).toBe(false);
  expect(readFileSync(`${VAULT}/Projects/Website/Launch.md`, 'utf8')).not.toContain('Planted');
  expect(readFileSync(`${VAULT}/Inbox/idea.md`, 'utf8')).toBe('An idea.\n');
  // Not a write, but the same route wiring: the archivist only answers in a mode the config sets up.
  expect((await request.post('/api/archivist', { data: { question: 'q', mode: 'local' } })).status()).toBe(400);
});

test('a long title stays inside its card on the corkboard', async ({ page, request }) => {
  const title = 'Wide Wandering Waterfalls of Wonderfully Wordy Memorable Headlines Without End';
  const response = await request.post('/api/capture', { data: { title, text: 'Long.' } });
  expect(response.status()).toBe(201);
  const href = ((await response.json()) as { href: string }).href;
  await page.goto(href.replace(/^\/notes\//, '/corkboard/'));

  const card = page
    .getByRole('group', { name: /^Liège centré sur/ })
    .getByRole('link', { name: new RegExp(`^${title}, `) });
  await expect(card).toBeVisible();
  const overflow = await card.evaluate((a) => {
    const paper = a.querySelector('rect')!.getBoundingClientRect();
    return [...a.querySelectorAll('text, foreignObject, foreignObject *')]
      .map((el) => el.getBoundingClientRect())
      .filter(
        (r) =>
          r.left < paper.left - 0.5 ||
          r.right > paper.right + 0.5 ||
          r.top < paper.top - 0.5 ||
          r.bottom > paper.bottom + 0.5,
      )
      .map(
        (r) =>
          `${r.left}-${r.right} x ${r.top}-${r.bottom} outside ${paper.left}-${paper.right} x ${paper.top}-${paper.bottom}`,
      );
  });
  expect(overflow).toEqual([]);
});

test('a note opens from a URL in decomposed Unicode, as macOS may write it', async ({ page, request }) => {
  expect((await request.post('/api/capture', { data: { title: 'Café crème', text: 'Accents.' } })).status()).toBe(201);
  expect((await page.goto(`/notes/Inbox/${encodeURIComponent('Café crème'.normalize('NFD'))}`))?.status()).toBe(200);
  await expect(page.getByRole('heading', { level: 1, name: 'Café crème' })).toBeVisible();
});

test('a long missing note name leaves its count whole inside the registers card', async ({ page, request }) => {
  const missing = 'Long Lists of Lingering Ledger Lines Leaning Past the Lovely Little Card Edge';
  const response = await request.post('/api/capture', {
    data: { title: 'Asks for a long note', text: `[[${missing}]]` },
  });
  expect(response.status()).toBe(201);
  await page.goto('/registers');

  const register = page.getByRole('region', { name: 'FICHES À CRÉER' });
  const row = register.getByRole('listitem').filter({ hasText: missing.slice(0, 20) });
  const count = row.getByText('demandée par 1 fiche');
  await expect(count).toBeVisible();
  const card = (await register.boundingBox())!;
  for (const part of [row, row.getByText(missing.slice(0, 20)), count]) {
    const box = (await part.boundingBox())!;
    expect(box.x + box.width, `${await part.textContent()} overflows the card`).toBeLessThanOrEqual(
      card.x + card.width + 0.5,
    );
  }
});

test('the registers keep long names inside their cards at every desktop width', async ({ page, request }) => {
  const title = 'An orphan note with a remarkably long title that keeps going well past the width of its card';
  expect((await request.post('/api/capture', { data: { title, text: 'Nobody links here.' } })).status()).toBe(201);

  for (const width of [1440, 1100, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/registers');
    await expect(page.getByRole('region', { name: /ORPHELINES/ }).getByRole('link', { name: title })).toBeVisible();
    const overflowing = await page.evaluate(() =>
      [...document.querySelectorAll('main section')].flatMap((section) => {
        const box = section.getBoundingClientRect();
        // What scrolls on purpose (the calendar, a wide table) is not an overflow.
        const scrolls = (el: Element) => {
          for (let p = el.parentElement; p && p !== section; p = p.parentElement) {
            if (['auto', 'scroll'].includes(getComputedStyle(p).overflowX)) return true;
          }
          return false;
        };
        return [...section.querySelectorAll('*')]
          .filter((el) => !scrolls(el) && el.getBoundingClientRect().right > box.right + 1)
          .map((el) => (el.textContent ?? '').trim().slice(0, 40));
      }),
    );
    expect(overflowing, `at ${width}px`).toEqual([]);
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth),
    ).toBe(true);
  }
});

// Projects (ADR 0010, 0013, 0014). The fixture's Website project uses the default columns, Job search its own.
const DAY = String.raw`\d{4}-\d{2}-\d{2}`;

test("a card dragged to another column changes the task's status on disk, dated in its history", async ({ page }) => {
  await page.goto('/projects/Website');
  const board = page.getByRole('group', { name: 'Tableau du projet Website' });
  await andRefresh(page, () =>
    board.getByRole('article', { name: 'Launch' }).dragTo(board.getByRole('region', { name: /^In progress,/ })),
  );
  await expect(board.getByRole('region', { name: 'In progress, 2 cartes' })).toContainText('Launch');
  expect(readFileSync(`${VAULT}/Projects/Website/Launch.md`, 'utf8')).toMatch(
    new RegExp(
      `^---\nstatus: In progress\npriority: low\nstart: 2026-11-20\ndue: 2026-11-28\nhistory:\n  - ${DAY} In progress\n---\nDomain bought and pointed at the host\.\n$`,
    ),
  );
});

test('a move is refused when the task changed in Obsidian meanwhile, and the board shows it where it is now', async ({
  page,
}) => {
  await page.goto('/projects/Website');
  const file = `${VAULT}/Projects/Website/Draft the copy.md`;
  const changed = readFileSync(file, 'utf8').replace('status: To do', 'status: Done');
  writeFileSync(file, changed);
  const board = page.getByRole('group', { name: 'Tableau du projet Website' });
  await board
    .getByRole('article', { name: 'Draft the copy' })
    .dragTo(board.getByRole('region', { name: /^In progress,/ }));
  await expect(page.getByRole('alert').filter({ hasText: 'Obsidian' })).toHaveText(
    "Cette tâche a bougé dans Obsidian entre-temps. Rien n'a été écrit : le tableau est rechargé, refais ton geste.",
  );
  await expect(board.getByRole('region', { name: /^Done,/ })).toContainText('Draft the copy');
  expect(readFileSync(file, 'utf8')).toBe(changed);
});

test("a task's properties are edited, added and removed from its panel", async ({ page }) => {
  await page.goto('/projects/Website');
  await page.getByRole('link', { name: 'Détails de Design the homepage' }).click();
  const dialog = page.getByRole('complementary', { name: 'Tâche Design the homepage' });
  await dialog.getByRole('button', { name: /^PROPRIÉTÉS · \d+$/ }).click();
  await dialog.getByLabel('priority', { exact: true }).fill('urgent');
  await dialog.getByRole('button', { name: 'Retirer owner' }).click();
  await dialog.getByRole('button', { name: 'Ajouter une propriété' }).click();
  const fresh = dialog.getByRole('group', { name: 'NOUVELLE PROPRIÉTÉ' });
  await fresh.getByLabel('Nom').fill('budget');
  await fresh.getByLabel('Type').selectOption('number');
  await fresh.getByRole('button', { name: 'Ajouter' }).click();
  await dialog.getByLabel('budget', { exact: true }).fill('1200');
  await andRefresh(page, () => dialog.getByRole('button', { name: 'Enregistrer' }).click());
  expect(readFileSync(`${VAULT}/Projects/Website/Design the homepage.md`, 'utf8')).toBe(
    '---\nstatus: In progress\npriority: urgent\nsize: 3\nstart: 2026-12-01\ndue: 2026-12-20\nbudget: 1200\n---\nLayout, colours and the hero section.\n',
  );
  await expect(page.getByRole('article', { name: 'Design the homepage' })).toContainText('urgent');
  await expect(dialog.getByLabel('budget', { exact: true })).toHaveValue('1200');
});

test("a task's content is edited in its panel and saved with its properties in one write (ADR 0015)", async ({
  page,
}) => {
  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FLaunch.md');
  const panel = page.getByRole('complementary', { name: 'Tâche Launch' });
  await expect(panel).toContainText('Domain bought and pointed at the host.');
  await panel.getByRole('button', { name: 'Modifier le contenu' }).click();
  const editor = panel.getByRole('textbox', { name: 'Markdown du contenu' });
  await expect(editor).toContainText('Domain bought and pointed at the host.');
  await expect(editor).not.toContainText('priority');
  await editor.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('DNS checked.');
  await panel.getByRole('button', { name: /^PROPRIÉTÉS · \d+$/ }).click();
  await panel.getByLabel('priority', { exact: true }).fill('high');
  await andRefresh(page, () => page.keyboard.press('ControlOrMeta+s'));
  await expect(panel).toContainText('DNS checked.');
  await expect(panel.getByRole('textbox', { name: 'Markdown du contenu' })).toBeHidden();
  const saved = readFileSync(`${VAULT}/Projects/Website/Launch.md`, 'utf8');
  expect(saved).toMatch(
    /^---\n[\s\S]*priority: high\n[\s\S]*---\nDomain bought and pointed at the host\.\nDNS checked\.$/,
  );
});

test('a content edit is refused when the body changed in Obsidian meanwhile, keeping the text typed', async ({
  page,
}) => {
  const file = `${VAULT}/Projects/Website/Design the homepage.md`;
  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FDesign%20the%20homepage.md');
  const panel = page.getByRole('complementary', { name: 'Tâche Design the homepage' });
  await panel.getByRole('button', { name: 'Modifier le contenu' }).click();
  const editor = panel.getByRole('textbox', { name: 'Markdown du contenu' });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Mine.');
  const before = readFileSync(file, 'utf8');
  const theirs = before.replace('Layout, colours and the hero section.', 'Changed in Obsidian.');
  writeFileSync(file, theirs);

  await andRefresh(page, () => panel.getByRole('button', { name: 'Enregistrer' }).click());
  const conflict = panel.getByRole('alert');
  await expect(conflict).toContainText('Le contenu a changé dans Obsidian entre-temps.');
  await expect(editor).toContainText('Mine.');
  expect(readFileSync(file, 'utf8')).toBe(theirs);

  await conflict.getByRole('button', { name: 'Recharger le contenu' }).click();
  await expect(editor).toContainText('Changed in Obsidian.');
  await expect(editor).not.toContainText('Mine.');
});

test("a project note's content is edited in the panel, its properties left as they are", async ({ page }) => {
  const file = `${VAULT}/Projects/Website/Hosting notes.md`;
  const before = readFileSync(file, 'utf8');
  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FHosting%20notes.md');
  const panel = page.getByRole('complementary', { name: 'Note Hosting notes' });
  await panel.getByRole('button', { name: 'Modifier le contenu' }).click();
  const editor = panel.getByRole('textbox', { name: 'Markdown du contenu' });
  await editor.click();
  await page.keyboard.press('ControlOrMeta+End');
  await page.keyboard.type('Served from a VPS.');
  await andRefresh(page, () => panel.getByRole('button', { name: 'Enregistrer' }).click());
  await expect(panel).toContainText('Served from a VPS.');
  expect(readFileSync(file, 'utf8')).toBe(`${before}Served from a VPS.`);
});

test('a task template is created from the board, and a task created in a column starts from it', async ({ page }) => {
  await page.goto('/projects/Job%20search');
  const templates = page.getByRole('region', { name: 'Modèle d’une nouvelle tâche' });
  await andRefresh(page, () => templates.getByRole('button', { name: 'Créer un modèle pour ce projet' }).click());
  await expect(templates.getByRole('link', { name: 'Task template - Job search' })).toBeVisible();
  await expect(templates).toContainText('Chaque nouvelle tâche part de ce modèle');
  expect(readFileSync(`${VAULT}/Templates/Task template - Job search.md`, 'utf8')).toBe(
    '---\nstatus:\ncreated: "{{date}}"\nstart:\ndue:\n---\n',
  );
  expect(readFileSync(`${VAULT}/Projects/Job search/Job search.md`, 'utf8')).toBe(
    '---\ncolumns:\n  - Found\n  - Applied\n  - Followed up\n  - Interview\n  - Rejected\nfollowUp:\n  - "Applied: 2"\ntemplate: "[[Templates/Task template - Job search]]"\n---\nOffers found, applications sent, and where each one stands.\n',
  );

  const found = page.getByRole('region', { name: /^Found,/ });
  await found.getByRole('button', { name: '+ tâche' }).click();
  await found.getByLabel('Nouvelle tâche dans Found').fill('Umbrella - Backend developer');
  await andRefresh(page, () => found.getByLabel('Nouvelle tâche dans Found').press('Enter'));
  await expect(page.getByRole('region', { name: 'Found, 2 cartes' })).toContainText('Umbrella - Backend developer');
  expect(readFileSync(`${VAULT}/Projects/Job search/Tasks/Umbrella - Backend developer.md`, 'utf8')).toMatch(
    new RegExp(`^---\nstatus: Found\ncreated: "${DAY}"\nstart:\ndue:\nhistory:\n  - ${DAY} Found\n---\n$`),
  );
});

test('a project created from the site gets its folder, its project note and its Obsidian view, then its own columns', async ({
  page,
}) => {
  await page.goto('/projects');
  await page.getByLabel('Nom du projet').fill('Garden');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page).toHaveURL('/projects/Garden');
  await expect(page.getByRole('heading', { level: 1, name: 'Garden' })).toBeVisible();
  expect(readFileSync(`${VAULT}/Projects/Garden/Garden.md`, 'utf8')).toBe('');
  expect(readFileSync(`${VAULT}/Projects/Garden/Garden.base`, 'utf8')).toContain('type: kanban');
  await expect(page.getByRole('link', { name: 'Vue Obsidian ↗' })).toHaveAttribute(
    'href',
    'obsidian://open?vault=vault&file=Projects%2FGarden%2FGarden.base',
  );

  await page.getByRole('button', { name: 'Colonnes' }).click();
  const dialog = page.getByRole('dialog', { name: 'Colonnes du tableau' });
  await dialog.getByRole('button', { name: '+ colonne' }).click();
  await dialog.getByLabel('Colonne 4').fill('Someday');
  await dialog.getByRole('button', { name: 'Déplacer Someday' }).press('ArrowUp');
  await andRefresh(page, () => dialog.getByRole('button', { name: 'Enregistrer' }).click());
  const board = page.getByRole('group', { name: 'Tableau du projet Garden' });
  await expect(board.getByRole('region')).toHaveText([/^To do/, /^In progress/, /^Someday/, /^Done/]);
  expect(readFileSync(`${VAULT}/Projects/Garden/Garden.md`, 'utf8')).toBe(
    '---\ncolumns:\n  - To do\n  - In progress\n  - Someday\n  - Done\n---\n',
  );

  // A column dragged by its handle onto the first row, and given a colour (ADR 0020).
  await page.getByRole('button', { name: 'Colonnes' }).click();
  await dialog.getByRole('button', { name: 'Déplacer Done' }).dragTo(dialog.getByRole('listitem').first());
  await expect(dialog.getByRole('textbox').first()).toHaveValue('Done');
  await dialog.getByLabel('Couleur de Done').selectOption({ label: 'Vert' });
  await andRefresh(page, () => dialog.getByRole('button', { name: 'Enregistrer' }).click());
  await expect(board.getByRole('region')).toHaveText([/^Done/, /^To do/, /^In progress/, /^Someday/]);
  await expect(board.getByRole('region', { name: /^Done,/ })).toHaveAttribute('data-color', 'green');
  expect(readFileSync(`${VAULT}/Projects/Garden/Garden.md`, 'utf8')).toBe(
    '---\ncolumns:\n  - Done\n  - To do\n  - In progress\n  - Someday\ncolors:\n  - "Done: green"\n---\n',
  );

  await page.goto('/projects');
  await page.getByLabel('Nom du projet').fill('garden');
  await page.getByRole('button', { name: 'Créer le projet' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'projet' })).toHaveText('Un projet porte déjà ce nom.');
});

test('the Obsidian view of an existing project is written once, with its columns', async ({ page }) => {
  await page.goto('/projects/Website');
  await andRefresh(page, () => page.getByRole('button', { name: 'Créer la vue Obsidian' }).click());
  await expect(page.getByRole('link', { name: 'Vue Obsidian ↗' })).toBeVisible();
  expect(readFileSync(`${VAULT}/Projects/Website/Website.base`, 'utf8')).toContain(
    'groupOrder:\n      - "To do"\n      - "In progress"\n      - "Done"\n',
  );
});

test('settings saved from their page apply without a restart, never over a config changed on disk (ADR 0018)', async ({
  page,
}) => {
  const configFile = resolve('.cache-e2e/config.json');
  const original = readFileSync(configFile, 'utf8');
  try {
    await page.goto('/');
    await page.getByRole('link', { name: 'Réglages' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Les réglages' })).toBeVisible();
    await page.getByRole('heading', { name: 'Le vault' }).click();
    const owner = page.getByLabel('Propriétaire');
    const save = page.getByRole('button', { name: 'Enregistrer' });
    await expect(owner).toHaveValue('Test');

    await owner.fill('Archives');
    await save.click();
    await expect(page.getByText('Rangé. Le tiroir en tient déjà compte.')).toBeVisible();
    await expect(page.getByText('KASTEN · ARCHIVES')).toBeVisible();
    expect(JSON.parse(readFileSync(configFile, 'utf8'))).toEqual({ ...JSON.parse(original), owner: 'Archives' });

    // A folder pinned from the page gets its tab in the header at once.
    await page.getByRole('button', { name: '+ épingler un dossier' }).click();
    const added = page.getByRole('list', { name: 'Onglets épinglés' }).getByRole('listitem').last();
    await added.getByLabel('Nom affiché').fill('Écriture');
    await added.getByLabel('Dossier dans le vault').fill('Writing');
    await save.click();
    await expect(
      page.getByRole('navigation', { name: 'Rubriques' }).getByRole('link', { name: 'Écriture' }),
    ).toBeVisible();

    const changedElsewhere = readFileSync(configFile, 'utf8').replace('"Archives"', '"Elsewhere"');
    writeFileSync(configFile, changedElsewhere);
    await owner.fill('Mine');
    await save.click();
    await expect(page.getByRole('alert').filter({ hasText: 'config.json' })).toContainText(
      'config.json a changé sur le disque',
    );
    await expect(owner).toHaveValue('Mine');
    expect(readFileSync(configFile, 'utf8')).toBe(changedElsewhere);
    await page.getByRole('button', { name: 'Recharger' }).click();
    await expect(owner).toHaveValue('Elsewhere');
  } finally {
    writeFileSync(configFile, original);
  }
});

test('a vault that writes the day first gets its timeline and its date fields from the date format of the settings (ADR 0048)', async ({
  page,
}) => {
  const configFile = resolve('.cache-e2e/config.json');
  const original = readFileSync(configFile, 'utf8');
  const folder = `${VAULT}/Projects/Orchard`;
  const file = `${folder}/Plant the hedge.md`;
  const timeline = page.getByRole('region', { name: 'Frise du projet Orchard' });
  mkdirSync(folder);
  try {
    writeFileSync(file, '---\nstatus: To do\nstart: 03-12-2026\ndue: 15-12-2026\n---\n');
    await expect(async () => {
      await page.goto('/projects/Orchard/timeline');
      await expect(page.getByText('Sans date (1)')).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(page.getByText('(YYYY-MM-DD)')).toBeVisible();

    await page.goto('/settings');
    await page.getByRole('heading', { name: 'Le vault' }).click();
    const format = page.getByLabel('Format des dates');
    await expect(format).toHaveValue('');
    await expect(page.getByText('Lu dans tes fiches : YYYY-MM-DD, comme 2026-12-24.')).toBeVisible();
    await format.fill('MM-YYYY');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText(/dateFormat must write a whole day/)).toBeVisible();
    expect(readFileSync(configFile, 'utf8')).toBe(original);
    await format.fill('DD-MM-YYYY');
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Rangé. Le tiroir en tient déjà compte.')).toBeVisible();

    await page.goto('/projects/Orchard/timeline');
    await timeline.getByRole('link', { name: 'Plant the hedge, du 3 décembre au 15 décembre' }).click();
    const panel = page.getByRole('complementary', { name: 'Tâche Plant the hedge' });
    await panel.getByRole('button', { name: /^PROPRIÉTÉS · \d+$/ }).click();
    await expect(panel.getByLabel('start', { exact: true })).toHaveValue('2026-12-03');
    await panel.getByLabel('due', { exact: true }).fill('2026-12-20');
    await andRefresh(page, () => panel.getByRole('button', { name: 'Enregistrer' }).click());
    expect(readFileSync(file, 'utf8')).toBe('---\nstatus: To do\nstart: 03-12-2026\ndue: 20-12-2026\n---\n');
    await expect(timeline.getByRole('link', { name: 'Plant the hedge, du 3 décembre au 20 décembre' })).toBeVisible();
  } finally {
    writeFileSync(configFile, original);
    rmSync(folder, { recursive: true });
  }
});

test('the header tabs are moved and hidden from the settings page, a hidden one still open by its address (ADR 0032)', async ({
  page,
}) => {
  const configFile = resolve('.cache-e2e/config.json');
  const original = readFileSync(configFile, 'utf8');
  const header = page.getByRole('navigation', { name: 'Rubriques' });
  try {
    await page.goto('/settings');
    await page.getByRole('heading', { name: 'Les onglets' }).click();
    const list = page.getByRole('list', { name: 'Onglets de l’en-tête' });
    const save = page.getByRole('button', { name: 'Enregistrer' });
    // The arrows move the pinned folder to the top; a drag puts the registers just under it.
    await list.getByRole('button', { name: 'Déplacer Reading list' }).focus();
    for (let step = 0; step < 7; step += 1) await page.keyboard.press('ArrowUp');
    await list.getByRole('button', { name: 'Déplacer Les registres' }).dragTo(list.getByRole('listitem').nth(1));
    await list.getByRole('checkbox', { name: 'Afficher Le liège dans l’en-tête' }).uncheck();
    await save.click();
    await expect(page.getByText('Rangé. Le tiroir en tient déjà compte.')).toBeVisible();

    await expect(header.getByRole('link')).toHaveText([
      'Reading list',
      'Les registres',
      'Le bureau',
      'Le tiroir',
      'Les projets',
      "L'archiviste",
      'Job search',
      'Notes only',
      'Fixture',
      'First API',
    ]);
    await expect(page.getByRole('link', { name: 'Réglages' })).toBeVisible();
    expect(JSON.parse(readFileSync(configFile, 'utf8')).tabs).toEqual({
      order: [
        'pinned:Reading',
        'registers',
        'desk',
        'drawer',
        'corkboard',
        'projects',
        'archivist',
        'pinned:Projects/Job search',
        'pinned:Knowledge/Architecture',
        'plugin:fixture',
        'plugin:first-api',
      ],
      hidden: ['corkboard'],
    });

    await page.goto('/corkboard');
    await expect(page.getByText('ÉPINGLÉE AU CENTRE')).toBeVisible();
    await expect(header.getByRole('link', { name: 'Le liège' })).toHaveCount(0);
  } finally {
    // The app keeps what was saved last: the corkboard's tab comes back for the tests after this one.
    await page.goto('/settings');
    await page.getByRole('heading', { name: 'Les onglets' }).click();
    await page.getByRole('checkbox', { name: 'Afficher Le liège dans l’en-tête' }).check();
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Rangé. Le tiroir en tient déjà compte.')).toBeVisible();
    writeFileSync(configFile, original);
  }
});

// Last: it empties the daily folder, which the other tests rely on.
test('a vault without any daily note invites to start the first one, which the card then creates', async ({ page }) => {
  rmSync(`${VAULT}/Journal`, { recursive: true, force: true });
  // The watcher drops the deleted notes from the index shortly after.
  await expect(async () => {
    await page.goto('/');
    await expect(page.getByText("Ta première daily t'attend")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole('link', { name: 'Ouvrir dans Obsidian' })).toHaveCount(0);

  await page.goto('/registers');
  await expect(page.getByText('Aucune daily trouvée.')).toBeVisible();

  await page.goto('/');
  await page.getByRole('button', { name: 'Commencer la première' }).click();
  await expect(page).toHaveURL(/\/notes\/Journal\//);
  const path = decodeURIComponent(new URL(page.url()).pathname.replace(/^\/notes\//, ''));
  const name = path.split('/').at(-1)!;
  expect(readFileSync(`${VAULT}/${path}.md`, 'utf8')).toBe(`# ${name}\n`);
});

test('a task is deleted from its panel where Obsidian sends deleted notes, never one with sub-tasks left (ADR 0019)', async ({
  page,
}) => {
  // The vault's own trash, read at the moment of deleting: the machine's trash is left alone.
  const app = `${VAULT}/.obsidian/app.json`;
  writeFileSync(app, JSON.stringify({ ...JSON.parse(readFileSync(app, 'utf8')), trashOption: 'local' }));

  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FDesign%20the%20homepage.md');
  const parent = page.getByRole('complementary', { name: 'Tâche Design the homepage' });
  page.once('dialog', (dialog) => void dialog.accept());
  await parent.getByRole('button', { name: 'Supprimer la tâche' }).click();
  await expect(parent.getByRole('alert')).toHaveText(
    "Cette tâche a encore des sous-tâches : supprime-les ou rattache-les ailleurs d'abord.",
  );
  expect(existsSync(`${VAULT}/Projects/Website/Design the homepage.md`)).toBe(true);

  await page.goto('/projects/Website?peek=Projects%2FWebsite%2FDraft%20the%20copy.md');
  const panel = page.getByRole('complementary', { name: 'Tâche Draft the copy' });
  const asked = new Promise<string>((resolve) =>
    page.once('dialog', (dialog) => {
      resolve(dialog.message());
      void dialog.accept();
    }),
  );
  await panel.getByRole('button', { name: 'Supprimer la tâche' }).click();
  expect(await asked).toBe("Envoyer « Draft the copy » dans la corbeille du vault (.trash) ? Tu pourras l'y repêcher.");
  await expect(page).toHaveURL('/projects/Website');
  await expect(page.getByRole('article', { name: 'Draft the copy' })).toHaveCount(0);
  expect(existsSync(`${VAULT}/Projects/Website/Draft the copy.md`)).toBe(false);
  expect(existsSync(`${VAULT}/.trash/Draft the copy.md`)).toBe(true);
});

test('the general template is written from a board at the root of the projects folder, shown apart on the projects page, and can be the only template (ADR 0022)', async ({
  page,
}) => {
  await page.goto('/projects/Garden');
  const templates = page.getByRole('region', { name: 'Modèle d’une nouvelle tâche' });
  await expect(templates).toContainText('Sans modèle, une nouvelle tâche n’a que son titre et son statut.');
  await andRefresh(page, () =>
    templates.getByRole('button', { name: 'Créer « Task template » dans Projects' }).click(),
  );
  await expect(templates.getByRole('link', { name: 'Task template' })).toHaveAttribute(
    'href',
    'obsidian://open?vault=vault&file=Projects%2FTask%20template',
  );
  expect(readFileSync(`${VAULT}/Projects/Task template.md`, 'utf8')).toBe(
    '---\nstatus:\ncreated: "{{date}}"\nstart:\ndue:\n---\n',
  );

  // A task created in a coloured column starts from it, and casts its shadow in the column's colour.
  const done = page.getByRole('region', { name: /^Done,/ });
  await done.getByRole('button', { name: '+ tâche' }).click();
  await done.getByLabel('Nouvelle tâche dans Done').fill('Plant tomatoes');
  await andRefresh(page, () => done.getByLabel('Nouvelle tâche dans Done').press('Enter'));
  const card = page.getByRole('article', { name: 'Plant tomatoes' });
  await expect(card).toHaveAttribute('data-shadow', 'column');
  expect(readFileSync(`${VAULT}/Projects/Garden/Tasks/Plant tomatoes.md`, 'utf8')).toMatch(
    new RegExp(`^---\nstatus: Done\ncreated: "${DAY}"\nstart:\ndue:\nhistory:\n  - ${DAY} Done\n---\n$`),
  );
  const shadow = (article: import('@playwright/test').Locator) =>
    article.evaluate((element) => getComputedStyle(element).boxShadow);
  const coloured = await shadow(card);
  await page.goto('/projects/Website');
  expect(coloured).not.toBe(await shadow(page.getByRole('article').first()));
  expect(coloured).not.toBe('none');

  await page.goto('/projects');
  const loose = page.getByRole('region', { name: 'À la racine du dossier' });
  const note = loose.getByRole('link', { name: /Task template/ });
  await expect(note).toContainText('Modèle général');
  await note.click();
  await expect(page).toHaveURL('/notes/Projects/Task%20template');

  // One template for every task: the project's own, which adds a company, sits out.
  const own = `${VAULT}/Templates/Task template - Job search.md`;
  writeFileSync(own, readFileSync(own, 'utf8').replace('status:\n', 'status:\ncompany:\n'));
  const configFile = resolve('.cache-e2e/config.json');
  const original = readFileSync(configFile, 'utf8');
  try {
    await page.goto('/settings');
    const mode = page.getByLabel('Modèles de tâche');
    await expect(mode).toHaveValue('merged');
    await mode.selectOption({ label: 'Un seul modèle pour toutes les tâches' });
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Rangé. Le tiroir en tient déjà compte.')).toBeVisible();
    expect(JSON.parse(readFileSync(configFile, 'utf8')).projects.templateMode).toBe('single');

    await page.goto('/projects/Job%20search');
    await expect(templates).toContainText('Le modèle lié par ce projet, Task template - Job search, est ignoré');
    await expect(templates.getByRole('button')).toHaveCount(0);
    const found = page.getByRole('region', { name: /^Found,/ });
    await found.getByRole('button', { name: '+ tâche' }).click();
    await found.getByLabel('Nouvelle tâche dans Found').fill('Initech - QA');
    await andRefresh(page, () => found.getByLabel('Nouvelle tâche dans Found').press('Enter'));
    expect(readFileSync(`${VAULT}/Projects/Job search/Tasks/Initech - QA.md`, 'utf8')).toMatch(
      new RegExp(`^---\nstatus: Found\ncreated: "${DAY}"\nstart:\ndue:\nhistory:\n  - ${DAY} Found\n---\n$`),
    );

    await page.goto('/settings');
    await page.getByLabel('Modèles de tâche').selectOption({ label: 'Modèle général + modèle par projet' });
    await page.getByRole('button', { name: 'Enregistrer' }).click();
    await expect(page.getByText('Rangé. Le tiroir en tient déjà compte.')).toBeVisible();
  } finally {
    writeFileSync(configFile, original);
  }
});

test('a plugin changes a status of its folder through the single writer, dated in the history (ADR 0031)', async ({
  page,
}) => {
  const file = `${VAULT}/Projects/Job search/Acme - Frontend developer.md`;
  const before = readFileSync(file, 'utf8');
  await page.goto('/plugins/fixture');
  const plugin = page.frameLocator('iframe[title="Plugin Fixture plugin"]');
  await plugin.getByRole('button', { name: 'Advance Acme - Frontend developer' }).click();
  await expect(plugin.locator('#outcome')).toHaveText('setProperties 200');
  await expect(plugin.locator('#notes')).toContainText('Acme - Frontend developer: Followed up');
  const after = readFileSync(file, 'utf8');
  expect(
    after.replace('status: Followed up', 'status: Applied').replace(/  - \d{4}-\d{2}-\d{2} Followed up\n/, ''),
  ).toBe(before);
});

test('a plugin on API v2 creates a note, rewrites it only as it read it, and follows its link (ADR 0035)', async ({
  page,
}) => {
  const file = `${VAULT}/Projects/Job search/Written by a plugin.md`;
  await page.goto('/plugins/fixture');
  const plugin = page.frameLocator('iframe[title="Plugin Fixture plugin"]');
  const outcome = plugin.locator('#outcome');
  await expect(plugin.locator('#notes')).toContainText('Acme');

  await plugin.getByRole('button', { name: 'Create note' }).click();
  await expect(outcome).toHaveText('createNote 200');
  expect(readFileSync(file, 'utf8')).toBe('First text.\n');

  writeFileSync(file, 'Changed in Obsidian.\n');
  await plugin.getByRole('button', { name: 'Rewrite note' }).click();
  await expect(outcome).toHaveText('setBody 409 Changed in Obsidian.');
  expect(readFileSync(file, 'utf8')).toBe('Changed in Obsidian.\n');

  await plugin.getByRole('button', { name: 'Rewrite note' }).click();
  await expect(outcome).toHaveText('setBody 200');
  expect(readFileSync(file, 'utf8')).toBe('Second text, see [[CQRS]].\n');

  await plugin.getByRole('button', { name: 'Follow link' }).click();
  await expect(page).toHaveURL(/\/notes\/.*CQRS$/);
});

test('a plugin that stayed on API v1 is refused a new note, and none is written (ADR 0035)', async ({ page }) => {
  await page.goto('/plugins/first-api');
  const plugin = page.frameLocator('iframe[title="Plugin First API plugin"]');
  await expect(plugin.locator('#meta')).toHaveText(/^API v1 · \d+ notes$/);
  await plugin.getByRole('button', { name: 'Create note' }).click();
  await expect(plugin.locator('#outcome')).toHaveText('createNote 400');
  expect(existsSync(`${VAULT}/Projects/Job search/Written by the first API.md`)).toBe(false);
});
