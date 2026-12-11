import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contentVersion } from '@/authoring/writer';
import type { VaultSettings } from '@/settings/settings';
import { testVault } from './test-vault';

let settings: VaultSettings;
const refreshIndex = vi.fn(async () => {});
vi.mock('@/vault-index/index-service', () => ({ getIndex: () => ({ settings }), refreshIndex: () => refreshIndex() }));

const notes = await import('./notes/route');
const capture = await import('./capture/route');
const drafts = await import('./drafts/route');
const daily = await import('./daily/today/route');

const json = (method: string, url: string, body?: unknown) =>
  new Request(`http://127.0.0.1:3000${url}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

beforeEach(() => {
  settings = testVault();
  refreshIndex.mockClear();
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
    writeFileSync(join(settings.vaultDir, 'Inbox', 'Binary.md'), Buffer.from([0xff, 0xfe]));
    expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FBinary.md'))).status).toBe(422);
  });

  it('answers 404 for a missing note and 400 for a path outside the vault', async () => {
    expect((await notes.GET(json('GET', '/api/notes?path=Inbox%2FMissing.md'))).status).toBe(404);
    expect((await notes.GET(json('GET', '/api/notes?path=..%2Fsecret.md'))).status).toBe(400);
    expect((await notes.GET(json('GET', '/api/notes'))).status).toBe(400);
  });
});

describe('PUT /api/notes', () => {
  const put = (path: string, body: unknown) => notes.PUT(json('PUT', `/api/notes?path=${encodeURIComponent(path)}`, body));

  it('saves at the version read and answers the new version', async () => {
    const response = await put('Inbox/Note.md', { body: 'Edited', version: contentVersion('On disk') });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ version: contentVersion('Edited') });
    expect(readFileSync(join(settings.vaultDir, 'Inbox', 'Note.md'), 'utf8')).toBe('Edited');
    expect(refreshIndex).toHaveBeenCalled();
  });

  it('answers 409 with the content on disk when the note changed meanwhile', async () => {
    writeFileSync(join(settings.vaultDir, 'Inbox', 'Note.md'), 'From Obsidian');
    const response = await put('Inbox/Note.md', { body: 'Mine', version: contentVersion('On disk') });
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ body: 'From Obsidian', version: contentVersion('From Obsidian') });
  });

  it('answers the new version even when the index could not be refreshed, so a retry does not conflict', async () => {
    refreshIndex.mockRejectedValueOnce(new Error('index busy'));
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
});

describe('POST /api/capture', () => {
  it('files the capture after the capture template and answers its path', async () => {
    const response = await capture.POST(json('POST', '/api/capture', { title: 'Quick', text: 'Thought.' }));
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ path: 'Inbox/Quick.md', href: '/notes/Inbox/Quick' });
    expect(readFileSync(join(settings.vaultDir, 'Inbox', 'Quick.md'), 'utf8')).toBe('#capture\n\nThought.');
    expect(refreshIndex).toHaveBeenCalled();
  });

  it('answers 201 even when the index could not be refreshed', async () => {
    refreshIndex.mockRejectedValueOnce(new Error('index busy'));
    expect((await capture.POST(json('POST', '/api/capture', { title: 'Kept', text: 'x' }))).status).toBe(201);
    refreshIndex.mockRejectedValueOnce(new Error('index busy'));
    expect((await daily.POST()).status).toBe(201);
  });

  it('answers 409 when the name is taken and 400 for an unusable title', async () => {
    expect((await capture.POST(json('POST', '/api/capture', { title: 'Note', text: 'x' }))).status).toBe(409);
    expect((await capture.POST(json('POST', '/api/capture', { title: ' ?? ', text: 'x' }))).status).toBe(400);
    expect((await capture.POST(json('POST', '/api/capture', { title: 'x' }))).status).toBe(400);
  });
});

describe('POST /api/drafts', () => {
  it('files an accepted Draft after the capture template too', async () => {
    const response = await drafts.POST(json('POST', '/api/drafts', { title: 'Answer', body: 'Filed.' }));
    expect(response.status).toBe(201);
    expect(readFileSync(join(settings.vaultDir, 'Inbox', 'Answer.md'), 'utf8')).toBe('#capture\n\nFiled.');
  });
});

describe('POST /api/daily/today', () => {
  it("creates today's daily note once, then answers the one already there", async () => {
    const first = await daily.POST();
    expect(first.status).toBe(201);
    const { path, href } = await first.json();
    expect(path).toMatch(/^Journal\/\d{4}\/\d{2}-\d{2}-\d{4}\.md$/);
    expect(href).toBe(`/notes/${path.replace(/\.md$/, '')}`);
    expect(existsSync(join(settings.vaultDir, path))).toBe(true);
    const second = await daily.POST();
    expect(second.status).toBe(200);
    expect((await second.json()).path).toBe(path);
  });

  it('answers 404 with a reason when daily notes are not configured', async () => {
    settings = { ...settings, daily: null };
    const response = await daily.POST();
    expect(response.status).toBe(404);
    expect((await response.json()).error).toMatch(/not configured/);
  });
});
