import { openDatabase, pluck, type Database } from '@/vault-index/sqlite';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bodyVersion } from '@/authoring/properties';
import { contentVersion } from '@/authoring/writer';
import type { VaultSettings } from '@/settings/settings';
import type { RebuildResult } from '@/vault-index/index-service';
import { testVault } from './test-vault';

// A disk that fails on demand: reading a note named after an error code (`EIO.md`, `EACCES.md`...) fails with that code.
vi.mock('node:fs/promises', async (importOriginal) => {
  const fs = await importOriginal<typeof import('node:fs/promises')>();
  const readFile = ((path: Parameters<typeof fs.readFile>[0], ...rest: unknown[]) => {
    const code = /\/(E[A-Z]+)\.md$/.exec(String(path))?.[1];
    if (code) return Promise.reject(Object.assign(new Error(`${code}: disk failure`), { code }));
    return (fs.readFile as (...args: unknown[]) => Promise<unknown>)(path, ...rest);
  }) as typeof fs.readFile;
  return { ...fs, readFile, default: { ...fs, readFile } };
});

// The system trash of the machine running the tests is left alone: the call is recorded instead.
const toSystemTrash = vi.hoisted(() => vi.fn<(paths: string[], options: { glob: boolean }) => Promise<void>>());
vi.mock('trash', () => ({ default: toSystemTrash }));

// The real index over the test vault, in memory; `refreshFails` makes the next refresh fail.
interface State extends RebuildResult {
  db: Database;
  settings: VaultSettings;
}
let state: State;
let refreshFails = false;
vi.mock('@/vault-index/index-service', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/vault-index/index-service')>();
  return {
    ...actual,
    getIndex: () => state,
    refreshIndex: async () => {
      if (refreshFails) {
        refreshFails = false;
        throw new Error('index busy');
      }
      Object.assign(state, await actual.rebuildIndex(state.db, state.settings));
    },
  };
});
const { rebuildIndex } = await import('@/vault-index/index-service');

const notes = await import('./notes/route');
const capture = await import('./capture/route');
const drafts = await import('./drafts/route');
const daily = await import('./daily/today/route');
const search = await import('./search/route');
const vaultFile = await import('./vault-file/route');
const tasks = await import('./tasks/route');
const projects = await import('./projects/route');
const obsidianView = await import('./projects/obsidian-view/route');
const projectTemplate = await import('./projects/template/route');
const generalTemplate = await import('./projects/general-template/route');

const json = (method: string, url: string, body?: unknown) =>
  new Request(`http://127.0.0.1:3000${url}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? null : JSON.stringify(body),
  });

async function useVault(settings: VaultSettings) {
  const db = openDatabase(':memory:');
  state = { db, settings, ...(await rebuildIndex(db, settings)) };
}

const found = async (query: string): Promise<string[]> =>
  (
    (await (await search.GET(json('GET', `/api/search?q=${encodeURIComponent(query)}`))).json()) as { path: string }[]
  ).map((r) => r.path);

beforeEach(async () => {
  refreshFails = false;
  await useVault(testVault());
});

describe('GET /api/notes', () => {
  it('returns the content of a note and its version', async () => {
    const response = await notes.GET(json('GET', '/api/notes?path=Inbox%2FNote.md'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ body: 'On disk', version: contentVersion('On disk') });
  });

  it('answers 400 for a NUL character or a name too long, 422 for a note that is not UTF-8 text', async () => {
    expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FNo%00te.md'))).status).toBe(400);
    expect((await notes.GET(json('GET', `/api/notes?path=Inbox%2F${'a'.repeat(300)}.md`))).status).toBe(400);
    writeFileSync(join(state.settings.vaultDir, 'Inbox', 'Binary.md'), Buffer.from([0xff, 0xfe]));
    expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FBinary.md'))).status).toBe(422);
  });

  it('answers 404 for a missing note and 400 for a path outside the vault', async () => {
    expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FMissing.md'))).status).toBe(404);
    expect((await notes.GET(json('GET', '/api/notes?path=..%2Fsecret.md'))).status).toBe(400);
    expect((await notes.GET(json('GET', '/api/notes'))).status).toBe(400);
  });

  it('answers 400 for a symlink loop', async () => {
    symlinkSync('Loop.md', join(state.settings.vaultDir, 'Inbox', 'Loop.md'));
    expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FLoop.md'))).status).toBe(400);
  });

  // Root reads any file whatever its mode, so this one needs an ordinary user to mean anything.
  it.skipIf(process.getuid?.() === 0)(
    'answers 403 for a note the app may not read (skipped when running as root)',
    async () => {
      const file = join(state.settings.vaultDir, 'Inbox', 'Note.md');
      chmodSync(file, 0o000);
      try {
        expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FNote.md'))).status).toBe(403);
      } finally {
        chmodSync(file, 0o644);
      }
    },
  );

  it.each([
    ['EACCES', 403],
    ['EPERM', 403],
    ['ENAMETOOLONG', 400],
    ['ELOOP', 400],
    ['EINVAL', 400],
  ])('answers the client error a disk refusal %s stands for (%i)', async (code, status) => {
    writeFileSync(join(state.settings.vaultDir, 'Inbox', `${code}.md`), 'x');
    expect((await notes.GET(json('GET', `/api/notes?path=Inbox%2F${code}.md`))).status).toBe(status);
  });

  it('leaves any other disk failure to the server', async () => {
    writeFileSync(join(state.settings.vaultDir, 'Inbox', 'EIO.md'), 'x');
    await expect(notes.GET(json('GET', '/api/notes?path=Inbox%2FEIO.md'))).rejects.toThrow(/EIO/);
  });
});

describe('PUT /api/notes', () => {
  const put = (path: string, body: unknown) =>
    notes.PUT(json('PUT', `/api/notes?path=${encodeURIComponent(path)}`, body));

  it('saves at the version read, answers the new version, and the edit is found by search at once', async () => {
    const response = await put('Inbox/Note.md', { body: 'Edited with zebras', version: contentVersion('On disk') });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: contentVersion('Edited with zebras') });
    expect(readFileSync(join(state.settings.vaultDir, 'Inbox', 'Note.md'), 'utf8')).toBe('Edited with zebras');
    expect(await found('zebras')).toEqual(['Inbox/Note.md']);
  });

  it('answers 409 with the content on disk when the note changed meanwhile', async () => {
    writeFileSync(join(state.settings.vaultDir, 'Inbox', 'Note.md'), 'From Obsidian');
    const response = await put('Inbox/Note.md', { body: 'Mine', version: contentVersion('On disk') });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ body: 'From Obsidian', version: contentVersion('From Obsidian') });
  });

  it('answers the new version even when the index could not be refreshed, so a retry does not conflict', async () => {
    refreshFails = true;
    const response = await put('Inbox/Note.md', { body: 'Edited', version: contentVersion('On disk') });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: contentVersion('Edited') });
  });

  it('answers 400 for a NUL character in the path', async () => {
    expect((await put('Inbox/No\u0000te.md', { body: 'x', version: contentVersion('') })).status).toBe(400);
  });

  it('answers 404 for a deleted note and 400 for a bad request', async () => {
    expect((await put('Inbox/Gone.md', { body: 'x', version: contentVersion('') })).status).toBe(404);
    expect((await put('../escape.md', { body: 'x', version: contentVersion('') })).status).toBe(400);
    expect((await put('Inbox/Note.md', { body: 'x' })).status).toBe(400);
    expect((await put('Inbox/Note.md', { body: 'x', version: 'not a hash' })).status).toBe(400);
  });

  it('refuses a note over 2 MB and leaves the note as it was', async () => {
    expect(
      (await put('Inbox/Note.md', { body: 'a'.repeat(2_000_001), version: contentVersion('On disk') })).status,
    ).toBe(400);
    expect(readFileSync(join(state.settings.vaultDir, 'Inbox', 'Note.md'), 'utf8')).toBe('On disk');
    expect(
      (await put('Inbox/Note.md', { body: 'a'.repeat(2_000_000), version: contentVersion('On disk') })).status,
    ).toBe(200);
  });
});

describe('PATCH /api/notes', () => {
  const patch = (path: string, tick: unknown) =>
    notes.PATCH(json('PATCH', `/api/notes?path=${encodeURIComponent(path)}`, tick));
  const LIST = '---\ntags: [todo]\n---\n- [ ] one\n\t- [ ] two\n';
  const listFile = () => join(state.settings.vaultDir, 'Inbox', 'List.md');
  beforeEach(() => writeFileSync(listFile(), LIST));

  it('ticks the line of the body at the version read, and answers the new version', async () => {
    const response = await patch('Inbox/List.md', { version: contentVersion(LIST), line: 2, checked: true });
    expect(response.status).toBe(200);
    const ticked = '---\ntags: [todo]\n---\n- [ ] one\n\t- [x] two\n';
    expect(readFileSync(listFile(), 'utf8')).toBe(ticked);
    expect(await response.json()).toEqual({ version: contentVersion(ticked) });
  });

  it('answers 409 and writes nothing when the note changed meanwhile', async () => {
    writeFileSync(listFile(), `Added in Obsidian\n${LIST}`);
    const response = await patch('Inbox/List.md', { version: contentVersion(LIST), line: 1, checked: true });
    expect(response.status).toBe(409);
    expect(readFileSync(listFile(), 'utf8')).toBe(`Added in Obsidian\n${LIST}`);
  });

  it('answers 422 when the line is not a box in the opposite state', async () => {
    const version = contentVersion(LIST);
    expect((await patch('Inbox/List.md', { version, line: 1, checked: false })).status).toBe(422);
    expect((await patch('Inbox/List.md', { version, line: 9, checked: true })).status).toBe(422);
    expect(readFileSync(listFile(), 'utf8')).toBe(LIST);
  });

  it('answers 404 for a deleted note and 400 for a bad request', async () => {
    const version = contentVersion(LIST);
    expect((await patch('Inbox/Gone.md', { version, line: 1, checked: true })).status).toBe(404);
    expect((await patch('../escape.md', { version, line: 1, checked: true })).status).toBe(400);
    expect((await patch('Inbox/List.md', { version, line: 0, checked: true })).status).toBe(400);
    expect((await patch('Inbox/List.md', { version, line: 1.5, checked: true })).status).toBe(400);
    expect((await patch('Inbox/List.md', { version, line: 1, checked: 'yes' })).status).toBe(400);
    expect((await patch('Inbox/List.md', { version: 'not a hash', line: 1, checked: true })).status).toBe(400);
  });
});

describe('POST /api/capture', () => {
  it('files the capture after the capture template, answers its path, and search finds it at once', async () => {
    const response = await capture.POST(
      json('POST', '/api/capture', { title: 'Quick', text: 'Thought about zebras.' }),
    );
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ path: 'Inbox/Quick.md', href: '/notes/Inbox/Quick' });
    expect(readFileSync(join(state.settings.vaultDir, 'Inbox', 'Quick.md'), 'utf8')).toBe(
      '#capture\n\nThought about zebras.',
    );
    expect(await found('zebras')).toEqual(['Inbox/Quick.md']);
  });

  it('answers 201 even when the index could not be refreshed', async () => {
    refreshFails = true;
    expect((await capture.POST(json('POST', '/api/capture', { title: 'Kept', text: 'x' }))).status).toBe(201);
    refreshFails = true;
    expect((await daily.POST()).status).toBe(201);
  });

  it('answers 409 when the name is taken and 400 for an unusable title', async () => {
    expect((await capture.POST(json('POST', '/api/capture', { title: 'Note', text: 'x' }))).status).toBe(409);
    expect((await capture.POST(json('POST', '/api/capture', { title: ' ?? ', text: 'x' }))).status).toBe(400);
    expect((await capture.POST(json('POST', '/api/capture', { title: 'x' }))).status).toBe(400);
  });

  it('refuses a title over 500 characters or a text over 200,000, and files nothing', async () => {
    expect((await capture.POST(json('POST', '/api/capture', { title: 'a'.repeat(501), text: 'x' }))).status).toBe(400);
    expect(
      (await capture.POST(json('POST', '/api/capture', { title: 'Long', text: 'a'.repeat(200_001) }))).status,
    ).toBe(400);
    expect(existsSync(join(state.settings.vaultDir, 'Inbox', 'Long.md'))).toBe(false);
    expect(
      (await capture.POST(json('POST', '/api/capture', { title: 'Long', text: 'a'.repeat(200_000) }))).status,
    ).toBe(201);
  });

  it('answers 400 to a body that is not JSON', async () => {
    const request = new Request('http://127.0.0.1:3000/api/capture', { method: 'POST', body: 'not json' });
    expect((await capture.POST(request)).status).toBe(400);
  });
});

describe('POST /api/drafts', () => {
  it('files an accepted Draft after the capture template too', async () => {
    const response = await drafts.POST(json('POST', '/api/drafts', { title: 'Answer', body: 'Filed.' }));
    expect(response.status).toBe(201);
    expect(readFileSync(join(state.settings.vaultDir, 'Inbox', 'Answer.md'), 'utf8')).toBe('#capture\n\nFiled.');
  });

  it('refuses a Draft without a body, over the size limits, or not JSON, and files nothing', async () => {
    expect((await drafts.POST(json('POST', '/api/drafts', { title: 'Answer', text: 'Filed.' }))).status).toBe(400);
    expect((await drafts.POST(json('POST', '/api/drafts', { title: 'a'.repeat(501), body: 'x' }))).status).toBe(400);
    expect(
      (await drafts.POST(json('POST', '/api/drafts', { title: 'Answer', body: 'a'.repeat(200_001) }))).status,
    ).toBe(400);
    expect(
      (await drafts.POST(new Request('http://127.0.0.1:3000/api/drafts', { method: 'POST', body: '{' }))).status,
    ).toBe(400);
    expect(existsSync(join(state.settings.vaultDir, 'Inbox', 'Answer.md'))).toBe(false);
  });

  it('never replaces a note: a taken name answers 409, an unusable title 400', async () => {
    expect((await drafts.POST(json('POST', '/api/drafts', { title: 'note', body: 'Replaced?' }))).status).toBe(409);
    expect(readFileSync(join(state.settings.vaultDir, 'Inbox', 'Note.md'), 'utf8')).toBe('On disk');
    expect((await drafts.POST(json('POST', '/api/drafts', { title: ' ?? ', body: 'x' }))).status).toBe(400);
  });
});

describe('POST /api/daily/today', () => {
  it("creates today's daily note once, then answers the one already there", async () => {
    const first = await daily.POST();
    expect(first.status).toBe(201);
    const { path, href } = await first.json();
    expect(path).toMatch(/^Journal\/\d{4}\/\d{2}-\d{2}-\d{4}\.md$/);
    expect(href).toBe(`/notes/${path.replace(/\.md$/, '')}`);
    expect(existsSync(join(state.settings.vaultDir, path))).toBe(true);
    const second = await daily.POST();
    expect(second.status).toBe(200);
    expect((await second.json()).path).toBe(path);
  });

  it('answers 404 with a reason when daily notes are not configured', async () => {
    state.settings = { ...state.settings, daily: null };
    const response = await daily.POST();
    expect(response.status).toBe(404);
    expect((await response.json()).error).toMatch(/not configured/);
  });
});

describe('GET /api/search', () => {
  it('answers the matching notes with their link and the matched words highlighted', async () => {
    const response = await search.GET(json('GET', '/api/search?q=disk'));
    expect(response.status).toBe(200);
    const [result, ...rest] = await response.json();
    expect(rest).toEqual([]);
    expect(result).toMatchObject({ path: 'Inbox/Note.md', title: 'Note', href: '/notes/Inbox/Note' });
    expect(result.snippet).toContainEqual({ text: 'disk', hit: true });
  });

  it('answers an empty list without a query, and never fails on search syntax', async () => {
    expect(await (await search.GET(json('GET', '/api/search'))).json()).toEqual([]);
    for (const q of ['"', 'disk OR', '*', 'NEAR(', '-disk'])
      expect((await search.GET(json('GET', `/api/search?q=${encodeURIComponent(q)}`))).status, q).toBe(200);
  });

  it('refuses a query longer than the search field takes', async () => {
    const response = await search.GET(json('GET', `/api/search?q=${'disk '.repeat(101)}`));
    expect(response.status).toBe(400);
  });

  it('answers at most 12 notes', async () => {
    for (let i = 0; i < 15; i++) writeFileSync(join(state.settings.vaultDir, 'Inbox', `Zebra ${i}.md`), 'zebra');
    await useVault(state.settings);
    expect(await found('zebra')).toHaveLength(12);
  });
});

describe('GET /api/vault-file', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const get = (path: string) => vaultFile.GET(json('GET', `/api/vault-file?path=${encodeURIComponent(path)}`));

  beforeEach(async () => {
    const vault = state.settings.vaultDir;
    mkdirSync(join(vault, 'Images'));
    mkdirSync(join(vault, 'Private'));
    writeFileSync(join(vault, 'Images', 'diagram.png'), png);
    writeFileSync(
      join(vault, 'Images', 'Logo.SVG'),
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    writeFileSync(join(vault, 'Images', 'notes.txt'), 'plain text');
    writeFileSync(join(vault, 'Images', 'page.html'), '<script>alert(1)</script>');
    writeFileSync(join(vault, 'Private', 'photo.png'), png);
    await useVault({ ...state.settings, exclude: ['Private/**'] });
  });

  it('serves a media file the index listed, with its content type', async () => {
    const response = await get('Images/diagram.png');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('image/png');
    expect(Buffer.from(await response.arrayBuffer()).equals(png)).toBe(true);
    expect((await get('Images/Logo.SVG')).headers.get('content-type')).toBe('image/svg+xml');
  });

  it('keeps a vault file from running scripts in the app or being framed by another site', async () => {
    const response = await get('Images/Logo.SVG');
    expect(response.headers.get('content-security-policy')).toMatch(/(^|;\s*)sandbox(;|$)/);
    expect(response.headers.get('content-security-policy')).toMatch(/default-src 'none'/);
    expect(response.headers.get('content-security-policy')).toMatch(/frame-ancestors 'none'/);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
  });

  it.each([
    ['a note', 'Inbox/Note.md'],
    ['a file that is not media', 'Images/notes.txt'],
    ['a page that could run scripts', 'Images/page.html'],
    ['a media file in an excluded folder', 'Private/photo.png'],
    ['a media file the index does not know', 'Images/other.png'],
    ['a traversal out of the vault', '../diagram.png'],
    ['an absolute path', '/etc/passwd'],
    ['a hidden file', '.obsidian/icon.png'],
    ['no path at all', ''],
  ])('refuses %s', async (_case, path) => {
    expect((await get(path)).status).toBe(404);
  });

  it('refuses a listed file that became a link out of the vault since it was indexed', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'kasten-outside-'));
    writeFileSync(join(outside, 'secret.png'), png);
    rmSync(join(state.settings.vaultDir, 'Images', 'diagram.png'));
    symlinkSync(join(outside, 'secret.png'), join(state.settings.vaultDir, 'Images', 'diagram.png'));
    expect((await get('Images/diagram.png')).status).toBe(404);
  });
});

describe('PATCH /api/tasks', () => {
  const plan = () => join(state.settings.vaultDir, 'Projects', 'Site', 'Plan.md');
  beforeEach(async () => {
    mkdirSync(join(state.settings.vaultDir, 'Projects', 'Site'), { recursive: true });
    writeFileSync(plan(), '---\nstatus: To do\n---\nBody');
    await useVault(state.settings);
  });
  const patch = (body: unknown) => tasks.PATCH(json('PATCH', '/api/tasks', body));

  it('moves a task and refreshes the index, so the board shows it in its new column', async () => {
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: { status: 'Done' },
      expect: { status: 'To do' },
    });
    expect(response.status).toBe(200);
    expect(readFileSync(plan(), 'utf8')).toMatch(
      /^---\nstatus: Done\nhistory:\n {2}- \d{4}-\d{2}-\d{2} Done\n---\nBody$/,
    );
    expect(
      pluck(state.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Projects/Site/Plan.md'),
    ).toContain('"status":"Done"');
  });

  it('answers 409 with the properties as they are when one changed since it was read', async () => {
    writeFileSync(plan(), '---\nstatus: Doing\n---\nBody');
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: { status: 'Done' },
      expect: { status: 'To do' },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ properties: { status: 'Doing' } });
  });

  it('refreshes the index on a conflict, so the board that reloads shows the task where it is now', async () => {
    writeFileSync(plan(), '---\nstatus: Doing\n---\nBody');
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { status: 'Done' }, expect: { status: 'To do' } })).status,
    ).toBe(409);
    expect(
      pluck(state.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Projects/Site/Plan.md'),
    ).toContain('"status":"Doing"');
  });

  it('answers 404 for a task that is gone', async () => {
    expect(
      (await patch({ path: 'Projects/Site/Gone.md', set: { status: 'Done' }, expect: { status: 'To do' } })).status,
    ).toBe(404);
  });

  it('refuses a note outside the projects folder, or a request it cannot read', async () => {
    const move = { set: { status: 'Done' }, expect: { status: 'To do' } };
    expect((await patch({ path: 'Inbox/Note.md', ...move })).status).toBe(400);
    expect((await patch({ path: 'Projects/../Inbox/Note.md', ...move })).status).toBe(400);
    writeFileSync(join(state.settings.vaultDir, 'Projects', 'Loose.md'), '---\nstatus: To do\n---\n');
    expect((await patch({ path: 'Projects/Loose.md', ...move })).status).toBe(400);
    expect(readFileSync(join(state.settings.vaultDir, 'Inbox', 'Note.md'), 'utf8')).toBe('On disk');
    expect((await patch({ path: 'Projects/Site/Plan.md', set: { status: { nested: true } }, expect: {} })).status).toBe(
      400,
    );
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { 'bad: key': 'x' }, expect: { 'bad: key': null } })).status,
    ).toBe(400);
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { 'status ': 'Done' }, expect: { 'status ': null } })).status,
    ).toBe(400);
    expect((await patch({ path: 'Projects/Site/Plan.md', set: { '1e3': 'x' }, expect: { '1e3': null } })).status).toBe(
      400,
    );
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { owner: 'a\u0000b' }, expect: { owner: null } })).status,
    ).toBe(400);
    expect((await patch({ path: 'Projects/Site/Plan.md', set: { status: 'Done' }, expect: {} })).status).toBe(400);
    expect(readFileSync(plan(), 'utf8')).toBe('---\nstatus: To do\n---\nBody');
    expect((await patch(null)).status).toBe(400);
  });

  it('takes as the value the user saw anything a note can hold, an unquoted link read as a list in a list included', async () => {
    writeFileSync(plan(), '---\nstatus: To do\nrelated: [[Brand guide]]\n---\nBody');
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: { related: ['[[Brand guide]]'] },
      expect: { related: [['Brand guide']] },
    });
    expect(response.status).toBe(200);
    expect(readFileSync(plan(), 'utf8')).toBe('---\nstatus: To do\nrelated:\n  - "[[Brand guide]]"\n---\nBody');
  });

  it('changes a task of a pinned folder outside the projects folder, and no other note outside it (ADR 0012)', async () => {
    const offers = join(state.settings.vaultDir, 'Routines', 'Offers');
    mkdirSync(offers, { recursive: true });
    writeFileSync(join(offers, 'Acme.md'), '---\nstatus: Found\n---\n');
    writeFileSync(join(state.settings.vaultDir, 'Routines', 'Loose.md'), '---\nstatus: Found\n---\n');
    await useVault({
      ...state.settings,
      projects: {
        ...state.settings.projects,
        pinned: [{ label: 'Offers', folder: 'Routines/Offers' }],
      },
    });
    const move = { set: { status: 'Applied' }, expect: { status: 'Found' } };
    expect((await patch({ path: 'Routines/Offers/Acme.md', ...move })).status).toBe(200);
    expect(readFileSync(join(offers, 'Acme.md'), 'utf8')).toMatch(
      /^---\nstatus: Applied\nhistory:\n {2}- \d{4}-\d{2}-\d{2} Applied\n---\n$/,
    );
    expect((await patch({ path: 'Routines/Loose.md', ...move })).status).toBe(400);
    expect((await patch({ path: 'Routines/Offers/../Loose.md', ...move })).status).toBe(400);
    expect((await patch({ path: 'Routines/Offers 2/Acme.md', ...move })).status).toBe(400);
    expect(readFileSync(join(state.settings.vaultDir, 'Routines', 'Loose.md'), 'utf8')).toBe(
      '---\nstatus: Found\n---\n',
    );
  });

  it('refuses a symlink inside a pinned or project folder, which the index never holds, whatever it points at', async () => {
    const vault = state.settings.vaultDir;
    mkdirSync(join(vault, 'Routines', 'Offers'), { recursive: true });
    mkdirSync(join(vault, 'Private'));
    const diary = '---\nstatus: Found\n---\nMine.';
    writeFileSync(join(vault, 'Private', 'Diary.md'), diary);
    symlinkSync(join(vault, 'Private', 'Diary.md'), join(vault, 'Routines', 'Offers', 'Linked.md'));
    symlinkSync(join(vault, 'Private'), join(vault, 'Routines', 'Offers', 'Dir'));
    symlinkSync(join(vault, 'Private', 'Diary.md'), join(vault, 'Projects', 'Site', 'Linked.md'));
    await useVault({
      ...state.settings,
      projects: {
        ...state.settings.projects,
        pinned: [{ label: 'Offers', folder: 'Routines/Offers' }],
      },
    });
    const move = { set: { status: 'Applied' }, expect: { status: 'Found' } };
    for (const path of ['Routines/Offers/Linked.md', 'Routines/Offers/Dir/Diary.md', 'Projects/Site/Linked.md']) {
      expect((await patch({ path, ...move })).status, path).toBe(404);
    }
    expect(readFileSync(join(vault, 'Private', 'Diary.md'), 'utf8')).toBe(diary);
  });

  it('changes a task of a pinned folder in a vault that has no projects folder at all', async () => {
    const settings = testVault();
    mkdirSync(join(settings.vaultDir, 'Offers'));
    writeFileSync(join(settings.vaultDir, 'Offers', 'Acme.md'), '---\nstatus: Found\n---\n');
    await useVault({
      ...settings,
      projects: {
        ...settings.projects,
        pinned: [{ label: 'Offers', folder: 'Offers' }],
      },
    });
    expect(
      (await patch({ path: 'Offers/Acme.md', set: { status: 'Applied' }, expect: { status: 'Found' } })).status,
    ).toBe(200);
  });

  it('answers 422 for a task whose frontmatter it cannot read', async () => {
    writeFileSync(plan(), '---\nstatus: To do\ntitle: Offer: frontend\n---\nBody');
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { status: 'Done' }, expect: { status: 'To do' } })).status,
    ).toBe(422);
  });

  it('answers 422 for a task whose frontmatter is a lone value rather than properties, and leaves it as it was', async () => {
    writeFileSync(plan(), '---\njust some text\n---\nBody');
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { status: 'Done' }, expect: { status: 'To do' } })).status,
    ).toBe(422);
    expect(readFileSync(plan(), 'utf8')).toBe('---\njust some text\n---\nBody');
  });

  it('answers 409 for a note whose --- is never closed: like Obsidian, it reads no status there', async () => {
    writeFileSync(plan(), '---\nstatus: To do\nBody');
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: { status: 'Done' },
      expect: { status: 'To do' },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ properties: {} });
    expect(readFileSync(plan(), 'utf8')).toBe('---\nstatus: To do\nBody');
  });

  it('moves a task saved with a byte order mark, which it keeps', async () => {
    writeFileSync(plan(), '\uFEFF---\nstatus: To do\n---\nBody');
    expect(
      (await patch({ path: 'Projects/Site/Plan.md', set: { status: 'Done' }, expect: { status: 'To do' } })).status,
    ).toBe(200);
    expect(readFileSync(plan(), 'utf8')).toMatch(
      /^\uFEFF---\nstatus: Done\nhistory:\n {2}- \d{4}-\d{2}-\d{2} Done\n---\nBody$/,
    );
  });

  it('saves the body with the properties in one write (ADR 0015)', async () => {
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: {},
      expect: {},
      body: { text: 'New body', version: bodyVersion('Body') },
    });
    expect(response.status).toBe(200);
    expect(readFileSync(plan(), 'utf8')).toBe('---\nstatus: To do\n---\nNew body');
  });

  it('answers 409 with the body as it is when it changed since it was read', async () => {
    writeFileSync(plan(), '---\nstatus: To do\n---\nTheirs');
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: {},
      expect: {},
      body: { text: 'Mine', version: bodyVersion('Body') },
    });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ body: 'Theirs', bodyVersion: bodyVersion('Theirs') });
    expect(readFileSync(plan(), 'utf8')).toBe('---\nstatus: To do\n---\nTheirs');
  });

  it('answers 422 with its code for a body that would read as properties', async () => {
    writeFileSync(plan(), 'Plain');
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: {},
      expect: {},
      body: { text: '---\nstatus: x\n---\n', version: bodyVersion('Plain') },
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ code: 'body-reads-as-properties' });
    expect(readFileSync(plan(), 'utf8')).toBe('Plain');
  });

  it('refuses a body without a version it can check', async () => {
    const response = await patch({
      path: 'Projects/Site/Plan.md',
      set: {},
      expect: {},
      body: { text: 'x', version: 'v1' },
    });
    expect(response.status).toBe(400);
  });
});

describe('POST /api/tasks', () => {
  const vault = () => state.settings.vaultDir;
  beforeEach(async () => {
    mkdirSync(join(state.settings.vaultDir, 'Projects', 'Site'), { recursive: true });
    writeFileSync(join(state.settings.vaultDir, 'Projects', 'Site', 'Plan.md'), '---\nstatus: To do\n---\n');
    writeFileSync(join(state.settings.vaultDir, 'Inbox', 'Plan.md'), 'not a task');
    await useVault(state.settings);
  });
  const post = (body: unknown) => tasks.POST(json('POST', '/api/tasks', body));

  it('creates a task in the column it was asked from, and the board has it at once', async () => {
    const response = await post({ project: 'Site', title: 'Ship it', status: 'Done' });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({
      path: 'Projects/Site/Tasks/Ship it.md',
      href: '/notes/Projects/Site/Tasks/Ship%20it',
    });
    expect(readFileSync(join(vault(), 'Projects', 'Site', 'Tasks', 'Ship it.md'), 'utf8')).toMatch(
      /^---\nstatus: Done\nhistory:\n {2}- \d{4}-\d{2}-\d{2} Done\n---\n$/,
    );
    expect(
      pluck(state.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Projects/Site/Tasks/Ship it.md'),
    ).toContain('"status":"Done"');
  });

  it('starts it from the template the project note links to, found by name in the templates folder', async () => {
    writeFileSync(join(vault(), 'Templates', 'Task.md'), '---\nstatus:\nowner: me\n---\n# {{title}}\n');
    writeFileSync(join(vault(), 'Projects', 'Site', 'Site.md'), '---\ntemplate: "[[Task]]"\n---\n');
    await useVault(state.settings);
    expect((await post({ project: 'Site', title: 'From template', status: 'To do' })).status).toBe(201);
    expect(readFileSync(join(vault(), 'Projects', 'Site', 'Tasks', 'From template.md'), 'utf8')).toMatch(
      /^---\nstatus: To do\nowner: me\nhistory:\n.*\n---\n# From template\n$/,
    );
  });

  it('makes a sub-task of a task of the same project, and of nothing else', async () => {
    expect(
      (await post({ project: 'Site', title: 'Child', status: 'To do', parent: 'Projects/Site/Plan.md' })).status,
    ).toBe(201);
    expect(readFileSync(join(vault(), 'Projects', 'Site', 'Tasks', 'Child.md'), 'utf8')).toContain(
      'parent: "[[Projects/Site/Plan|Plan]]"',
    );
    expect((await post({ project: 'Site', title: 'Stray', status: 'To do', parent: 'Inbox/Plan.md' })).status).toBe(
      400,
    );
    expect(existsSync(join(vault(), 'Projects', 'Site', 'Tasks', 'Stray.md'))).toBe(false);
  });

  it('answers 409 for a taken name, 400 for an unusable title or request, 404 for an unknown project', async () => {
    expect((await post({ project: 'Site', title: 'plan', status: 'Done' })).status).toBe(409);
    expect((await post({ project: 'Site', title: ' ?? ', status: 'Done' })).status).toBe(400);
    expect((await post({ project: 'Site', title: 'X', status: '  ' })).status).toBe(400);
    expect((await post({ project: 'Site', title: 'X' })).status).toBe(400);
    expect((await post({ project: 'Nope', title: 'X', status: 'Done' })).status).toBe(404);
    expect((await post({ project: '../Inbox', title: 'X', status: 'Done' })).status).toBe(404);
    expect(readFileSync(join(vault(), 'Projects', 'Site', 'Plan.md'), 'utf8')).toBe('---\nstatus: To do\n---\n');
  });

  it('answers 422 when the template cannot be read as properties', async () => {
    writeFileSync(join(vault(), 'Projects', 'Site', 'Site.md'), '---\ntemplate: Templates/Broken\n---\n');
    writeFileSync(join(vault(), 'Templates', 'Broken.md'), '---\ntitle: Offer: x\n---\n');
    await useVault(state.settings);
    expect((await post({ project: 'Site', title: 'X', status: 'Done' })).status).toBe(422);
  });

  it('starts a frontmatter above a template opened by a --- never closed, which Obsidian reads as a rule', async () => {
    writeFileSync(join(vault(), 'Projects', 'Site', 'Site.md'), '---\ntemplate: Templates/Rule\n---\n');
    writeFileSync(join(vault(), 'Templates', 'Rule.md'), '---\nContext: why: and how\n');
    await useVault(state.settings);
    expect((await post({ project: 'Site', title: 'X', status: 'Done' })).status).toBe(201);
    expect(readFileSync(join(vault(), 'Projects', 'Site', 'Tasks', 'X.md'), 'utf8')).toMatch(
      /^---\nstatus: Done\nhistory:\n {2}- \d{4}-\d{2}-\d{2} Done\n---\n---\nContext: why: and how\n$/,
    );
  });
});

describe('DELETE /api/tasks', () => {
  const site = (name: string) => join(state.settings.vaultDir, 'Projects', 'Site', name);
  const PLAN = '---\nstatus: To do\n---\nPlan.';
  const CHILD = '---\nstatus: To do\nparent: "[[Plan]]"\n---\n';
  beforeEach(async () => {
    toSystemTrash.mockClear();
    mkdirSync(join(state.settings.vaultDir, 'Projects', 'Site'), { recursive: true });
    mkdirSync(join(state.settings.vaultDir, '.obsidian'), { recursive: true });
    writeFileSync(site('Plan.md'), PLAN);
    writeFileSync(site('Child.md'), CHILD);
    writeFileSync(site('Notes.md'), 'Not a task.');
    await useVault(state.settings);
  });
  const remove = (body: unknown) => tasks.DELETE(json('DELETE', '/api/tasks', body));
  const obsidianTrash = (option: string) =>
    writeFileSync(join(state.settings.vaultDir, '.obsidian', 'app.json'), JSON.stringify({ trashOption: option }));

  it("deletes a task where Obsidian's setting says, and the board loses it at once", async () => {
    obsidianTrash('local');
    const response = await remove({ path: 'Projects/Site/Child.md', version: contentVersion(CHILD), trash: 'local' });
    expect(response.status).toBe(200);
    expect(existsSync(site('Child.md'))).toBe(false);
    expect(readFileSync(join(state.settings.vaultDir, '.trash', 'Child.md'), 'utf8')).toBe(CHILD);
    expect(state.db.prepare('SELECT 1 FROM notes WHERE path = ?').get('Projects/Site/Child.md')).toBeUndefined();
  });

  it('sends it to the system trash when Obsidian has no setting, its default', async () => {
    expect(
      (await remove({ path: 'Projects/Site/Child.md', version: contentVersion(CHILD), trash: 'system' })).status,
    ).toBe(200);
    expect(toSystemTrash).toHaveBeenCalledWith([expect.stringMatching(/Child\.md$/)], { glob: false });
  });

  it('refuses a task that still has sub-tasks, saying so', async () => {
    obsidianTrash('none');
    const response = await remove({ path: 'Projects/Site/Plan.md', version: contentVersion(PLAN), trash: 'none' });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'has-subtasks' });
    expect(readFileSync(site('Plan.md'), 'utf8')).toBe(PLAN);
  });

  it('refuses a task changed since the panel read it, and leaves it there', async () => {
    obsidianTrash('none');
    writeFileSync(site('Child.md'), `${CHILD}Edited.`);
    const response = await remove({ path: 'Projects/Site/Child.md', version: contentVersion(CHILD), trash: 'none' });
    expect(response.status).toBe(409);
    expect(existsSync(site('Child.md'))).toBe(true);
  });

  it('refuses a deletion confirmed for another trash than the one Obsidian is set to now, and leaves the task there', async () => {
    obsidianTrash('none');
    const response = await remove({ path: 'Projects/Site/Child.md', version: contentVersion(CHILD), trash: 'local' });
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ code: 'trash-changed' });
    expect(readFileSync(site('Child.md'), 'utf8')).toBe(CHILD);
    const unknown = { path: 'Projects/Site/Child.md', version: contentVersion(CHILD), trash: 'shredder' };
    expect((await remove(unknown)).status).toBe(400);
  });

  it('answers 400 for a note that is no task of a project or a bad request, 404 for a task gone', async () => {
    obsidianTrash('none');
    const version = contentVersion('Not a task.');
    expect((await remove({ path: 'Projects/Site/Notes.md', version, trash: 'none' })).status).toBe(400);
    expect((await remove({ path: 'Inbox/Note.md', version: contentVersion('On disk'), trash: 'none' })).status).toBe(
      400,
    );
    expect((await remove({ path: 'Projects/Site/Child.md', trash: 'none' })).status).toBe(400);
    expect((await remove({ path: 'Projects/Site/Child.md', version: 'v1', trash: 'none' })).status).toBe(400);
    expect((await remove({ path: 'Projects/Site/Child.md', version: contentVersion(CHILD) })).status).toBe(400);
    rmSync(site('Child.md'));
    expect(
      (await remove({ path: 'Projects/Site/Child.md', version: contentVersion(CHILD), trash: 'none' })).status,
    ).toBe(404);
    expect(existsSync(join(state.settings.vaultDir, 'Inbox', 'Note.md'))).toBe(true);
  });
});

describe('POST /api/projects', () => {
  const post = (body: unknown) => projects.POST(json('POST', '/api/projects', body));

  it('creates the projects folder, named in the language of the vault, with a first project, and lists it at once', async () => {
    const response = await post({ name: 'Garden' });
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ name: 'Garden', folder: 'Projects/Garden', href: '/projects/Garden' });
    expect(existsSync(join(state.settings.vaultDir, 'Projects', 'Garden', 'Garden.md'))).toBe(true);
    expect(existsSync(join(state.settings.vaultDir, 'Projects', 'Garden', 'Garden.base'))).toBe(true);
    expect(pluck(state.db.prepare('SELECT COUNT(*) FROM notes WHERE path = ?')).get('Projects/Garden/Garden.md')).toBe(
      1,
    );
  });

  it('puts a new project in the projects folder the vault already has', async () => {
    mkdirSync(join(state.settings.vaultDir, 'Work', 'projets', 'Site'), { recursive: true });
    writeFileSync(join(state.settings.vaultDir, 'Work', 'projets', 'Site', 'Plan.md'), '---\nstatus: To do\n---\n');
    await useVault({ ...state.settings, locale: 'en' });
    expect(await (await post({ name: 'Garden' })).json()).toMatchObject({ folder: 'Work/projets/Garden' });
  });

  it('answers 409 for a project that exists, 400 for an unusable name', async () => {
    expect((await post({ name: 'Garden' })).status).toBe(201);
    expect((await post({ name: 'garden' })).status).toBe(409);
    expect((await post({ name: ' / ' })).status).toBe(400);
    expect((await post({ name: 'a'.repeat(201) })).status).toBe(400);
    expect((await post({})).status).toBe(400);
  });
});

describe('PATCH /api/projects', () => {
  const site = () => join(state.settings.vaultDir, 'Projects', 'Site');
  beforeEach(async () => {
    mkdirSync(site(), { recursive: true });
    writeFileSync(join(site(), 'Plan.md'), '---\nstatus: To do\n---\n');
    await useVault(state.settings);
  });
  const patch = (body: unknown) => projects.PATCH(json('PATCH', '/api/projects', body));

  it("sets a project's columns in its project note, creating the note when it has none", async () => {
    expect(
      (await patch({ project: 'Site', set: { columns: ['Backlog', 'Done'] }, expect: { columns: null } })).status,
    ).toBe(200);
    expect(readFileSync(join(site(), 'Site.md'), 'utf8')).toBe('---\ncolumns:\n  - Backlog\n  - Done\n---\n');
    expect(
      pluck(state.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Projects/Site/Site.md'),
    ).toContain('Backlog');
  });

  it('answers 409 with the properties as they are when they changed since the board was read, the index refreshed', async () => {
    writeFileSync(join(site(), 'Site.md'), '---\ncolumns: [A]\n---\n');
    const response = await patch({ project: 'Site', set: { columns: ['B'] }, expect: { columns: null } });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ properties: { columns: ['A'] } });
    expect(
      pluck(state.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Projects/Site/Site.md'),
    ).toContain('"columns":["A"]');
  });

  it('replaces columns the project note wrote as a text or as numbers, checked against them as written', async () => {
    writeFileSync(join(site(), 'Site.md'), '---\ncolumns: To do, Doing, Done\n---\n');
    await useVault(state.settings);
    expect(
      (await patch({ project: 'Site', set: { columns: ['To do', 'Done'] }, expect: { columns: 'To do, Doing, Done' } }))
        .status,
    ).toBe(200);
    writeFileSync(join(site(), 'Site.md'), '---\ncolumns: [1, 2]\n---\n');
    await useVault(state.settings);
    expect(
      (await patch({ project: 'Site', set: { columns: ['1', '2', '3'] }, expect: { columns: [1, 2] } })).status,
    ).toBe(200);
    expect(readFileSync(join(site(), 'Site.md'), 'utf8')).toBe('---\ncolumns:\n  - "1"\n  - "2"\n  - "3"\n---\n');
  });

  it('only changes the columns, with columns that are a list of distinct names', async () => {
    const change = (set: unknown) => patch({ project: 'Site', set, expect: { columns: null } });
    expect((await patch({ project: 'Site', set: { status: 'Done' }, expect: { status: null } })).status).toBe(400);
    expect((await patch({ project: 'Site', set: { template: 'x' }, expect: { template: null } })).status).toBe(400);
    expect((await change({ columns: [] })).status).toBe(400);
    expect((await change({ columns: ['A', ' '] })).status).toBe(400);
    expect((await change({ columns: ['A', 'A'] })).status).toBe(400);
    expect((await change({ columns: 'A' })).status).toBe(400);
    expect((await patch({ project: 'Nope', set: { columns: ['A'] }, expect: { columns: null } })).status).toBe(404);
    expect(existsSync(join(site(), 'Site.md'))).toBe(false);
  });

  it('refuses more than ten columns, or a name a task status could not take', async () => {
    const change = (columns: string[]) => patch({ project: 'Site', set: { columns }, expect: { columns: null } });
    const names = (count: number) => Array.from({ length: count }, (_, at) => `C${at + 1}`);
    expect((await change(names(11))).status).toBe(400);
    expect((await change(['A', 'B\u0007'])).status).toBe(400);
    expect((await change(['A', 'B\uD800'])).status).toBe(400);
    expect(existsSync(join(site(), 'Site.md'))).toBe(false);
    expect((await change(names(10))).status).toBe(200);
  });
});

describe('POST /api/projects/obsidian-view and /api/projects/template', () => {
  const site = () => join(state.settings.vaultDir, 'Projects', 'Site');
  beforeEach(async () => {
    mkdirSync(site(), { recursive: true });
    writeFileSync(join(site(), 'Plan.md'), '---\nstatus: Blocked\n---\n');
    await useVault(state.settings);
  });

  it("writes the project's Bases file once, with the board's columns, then answers 409", async () => {
    const response = await obsidianView.POST(json('POST', '/api/projects/obsidian-view', { project: 'Site' }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ path: 'Projects/Site/Site.base' });
    expect(readFileSync(join(site(), 'Site.base'), 'utf8')).toContain('      - "Done"\n      - "Blocked"\n');
    expect((await obsidianView.POST(json('POST', '/api/projects/obsidian-view', { project: 'Site' }))).status).toBe(
      409,
    );
    expect((await obsidianView.POST(json('POST', '/api/projects/obsidian-view', { project: 'Nope' }))).status).toBe(
      404,
    );
  });

  it("writes a task template into Obsidian's templates folder and links it, once", async () => {
    const response = await projectTemplate.POST(json('POST', '/api/projects/template', { project: 'Site' }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ path: 'Templates/Task template - Site.md' });
    expect(readFileSync(join(site(), 'Site.md'), 'utf8')).toBe(
      '---\ntemplate: "[[Templates/Task template - Site]]"\n---\n',
    );
    expect((await projectTemplate.POST(json('POST', '/api/projects/template', { project: 'Site' }))).status).toBe(409);
    expect((await projectTemplate.POST(json('POST', '/api/projects/template', {}))).status).toBe(400);
  });

  it('writes the general template at the root of the projects folder once, and never when the config names one (ADR 0022)', async () => {
    const response = await generalTemplate.POST();
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ path: 'Projects/Task template.md' });
    expect(readFileSync(join(state.settings.vaultDir, 'Projects', 'Task template.md'), 'utf8')).toContain('status:');
    expect(pluck(state.db.prepare('SELECT path FROM notes WHERE path = ?')).get('Projects/Task template.md')).toBe(
      'Projects/Task template.md',
    );
    expect((await generalTemplate.POST()).status).toBe(409);
    await useVault({ ...state.settings, projects: { ...state.settings.projects, template: 'Models/Task' } });
    expect((await generalTemplate.POST()).status).toBe(409);
  });

  it('refreshes the index when the project note got a template meanwhile, so the board stops offering one', async () => {
    writeFileSync(join(site(), 'Site.md'), '---\ntemplate: "[[Mine]]"\n---\n');
    expect((await projectTemplate.POST(json('POST', '/api/projects/template', { project: 'Site' }))).status).toBe(409);
    expect(
      pluck(state.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Projects/Site/Site.md'),
    ).toContain('[[Mine]]');
    expect(existsSync(join(state.settings.vaultDir, 'Templates', 'Task template - Site.md'))).toBe(false);
  });
});
