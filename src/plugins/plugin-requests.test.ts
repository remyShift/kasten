import { existsSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexVault, writeFiles, type IndexedVault } from '@/testing/temp-vault';
import { answerPluginRequest } from './plugin-requests';

const JOBS = {
  'Jobs/Jobs.md': '---\ncolumns:\n  - Spotted\n  - Applied\n---\n',
  'Jobs/Acme.md': '---\nstatus: Spotted\nurl: https://acme.test\n---\nNice team.\n',
  'Jobs/Old/Globex.md': '---\nstatus: Applied\n---\n',
  'Private/Diary.md': '---\nstatus: Spotted\n---\nSecret.\n',
  'Jobs.md': 'A note next to the folder, not in it.\n',
};
const V1 = { folder: 'Jobs', apiVersion: 1 };
const V2 = { folder: 'Jobs', apiVersion: 2 };

const onDisk = ({ vaultDir }: IndexedVault, path: string) => readFileSync(join(vaultDir, path), 'utf8');

async function read(vault: IndexedVault, path: string) {
  const answer = await answerPluginRequest(vault, V2, { type: 'readNote', path });
  return answer.body as { body: string; version: string };
}

describe('listNotes', () => {
  it("gives every note of the plugin's folder, sub-folders included, with its properties and modification time", async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, { type: 'listNotes' });
    expect(answer.status).toBe(200);
    const { notes } = answer.body as {
      notes: { path: string; title: string; properties: unknown; modified: number }[];
    };
    expect(notes.map(({ path }) => path).toSorted()).toEqual(['Jobs/Acme.md', 'Jobs/Jobs.md', 'Jobs/Old/Globex.md']);
    expect(notes.find(({ path }) => path === 'Jobs/Acme.md')).toMatchObject({
      title: 'Acme',
      properties: { status: 'Spotted', url: 'https://acme.test' },
      modified: expect.any(Number),
    });
  });

  it("gives the folder's statuses as its board reads them", async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, { type: 'listNotes' });
    expect(answer.body).toMatchObject({ statuses: ['Spotted', 'Applied'] });
  });

  it('leaves out a folder whose name differs only by its case, which SQLite LIKE would match', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, { ...V1, folder: 'jobs' }, { type: 'listNotes' });
    expect((answer.body as { notes: unknown[] }).notes).toEqual([]);
  });

  it('gives the default columns for a folder with no note yet', async () => {
    const vault = await indexVault(JOBS, { projects: { columns: ['Todo', 'Done'] } });
    const answer = await answerPluginRequest(vault, { ...V1, folder: 'Empty' }, { type: 'listNotes' });
    expect(answer.body).toEqual({ notes: [], statuses: ['Todo', 'Done'], dateFormat: 'YYYY-MM-DD' });
  });
});

describe('readNote', () => {
  it("gives a note of the folder's properties and body", async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, { type: 'readNote', path: 'Jobs/Acme.md' });
    expect(answer).toEqual({
      status: 200,
      body: { properties: { status: 'Spotted', url: 'https://acme.test' }, body: 'Nice team.\n' },
    });
  });

  it.each(['Private/Diary.md', 'Jobs.md', 'Jobs/../Private/Diary.md', 'Jobs/Missing.md', '/Jobs/Acme.md'])(
    'refuses %s, which is not an indexed note of the folder',
    async (path) => {
      const vault = await indexVault(JOBS);
      const answer = await answerPluginRequest(vault, V1, { type: 'readNote', path });
      expect(answer.status).toBe(404);
    },
  );
});

describe('a note gone from the disk before the index noticed', () => {
  it.each([
    { type: 'readNote', path: 'Jobs/Acme.md' },
    { type: 'setProperties', path: 'Jobs/Acme.md', set: { status: 'Applied' }, expect: { status: 'Spotted' } },
  ])('answers $type with a 404 the plugin can read', async (request) => {
    const vault = await indexVault(JOBS);
    rmSync(join(vault.vaultDir, 'Jobs/Acme.md'));
    const answer = await answerPluginRequest(vault, V1, request);
    expect(answer).toEqual({ status: 404, body: { error: expect.any(String) } });
  });
});

describe('setProperties', () => {
  it('changes a property through the single writer, dating a new status in the history', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, {
      type: 'setProperties',
      path: 'Jobs/Acme.md',
      set: { status: 'Applied' },
      expect: { status: 'Spotted' },
    });
    expect(answer.status).toBe(200);
    const written = readFileSync(join(vault.vaultDir, 'Jobs/Acme.md'), 'utf8');
    expect(written).toMatch(/status: Applied/);
    expect(written).toMatch(/history:\n\s+- "?\d{4}-\d{2}-\d{2} Applied/);
  });

  it('answers a conflict with the properties the note holds now, and writes nothing', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, {
      type: 'setProperties',
      path: 'Jobs/Acme.md',
      set: { status: 'Applied' },
      expect: { status: 'Rejected' },
    });
    expect(answer).toEqual({
      status: 409,
      body: { properties: { status: 'Spotted', url: 'https://acme.test' } },
    });
    expect(readFileSync(join(vault.vaultDir, 'Jobs/Acme.md'), 'utf8')).toBe(JOBS['Jobs/Acme.md']);
  });

  it('refuses a note outside the folder, and writes nothing', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, {
      type: 'setProperties',
      path: 'Private/Diary.md',
      set: { status: 'Applied' },
      expect: { status: 'Spotted' },
    });
    expect(answer.status).toBe(404);
    expect(readFileSync(join(vault.vaultDir, 'Private/Diary.md'), 'utf8')).toBe(JOBS['Private/Diary.md']);
  });
});

it('refuses a request it does not know', async () => {
  const vault = await indexVault(JOBS);
  expect((await answerPluginRequest(vault, V1, { type: 'deleteNote', path: 'Jobs/Acme.md' })).status).toBe(400);
});

describe('setBody', () => {
  it("replaces a note's body, its properties byte for byte as they were, and gives the new body's version", async () => {
    const note = '---\n# mine\nstatus:   "Spotted"\n---\nNice team.\n';
    const vault = await indexVault({ ...JOBS, 'Jobs/Acme.md': note });
    const { version } = await read(vault, 'Jobs/Acme.md');
    const answer = await answerPluginRequest(vault, V2, {
      type: 'setBody',
      path: 'Jobs/Acme.md',
      text: 'Great team.\n',
      version,
    });
    expect(onDisk(vault, 'Jobs/Acme.md')).toBe('---\n# mine\nstatus:   "Spotted"\n---\nGreat team.\n');
    expect(answer).toEqual({ status: 200, body: { version: (await read(vault, 'Jobs/Acme.md')).version } });
  });

  it('answers a conflict with the body the note holds now, and writes nothing', async () => {
    const vault = await indexVault(JOBS);
    const { version } = await read(vault, 'Jobs/Jobs.md');
    const answer = await answerPluginRequest(vault, V2, {
      type: 'setBody',
      path: 'Jobs/Acme.md',
      text: 'Great team.\n',
      version,
    });
    const now = await read(vault, 'Jobs/Acme.md');
    expect(answer).toEqual({ status: 409, body: { body: 'Nice team.\n', version: now.version } });
    expect(onDisk(vault, 'Jobs/Acme.md')).toBe(JOBS['Jobs/Acme.md']);
  });

  it('is no conflict when only a property changed meanwhile', async () => {
    const vault = await indexVault(JOBS);
    const { version } = await read(vault, 'Jobs/Acme.md');
    writeFiles(vault.vaultDir, { 'Jobs/Acme.md': '---\nstatus: Applied\n---\nNice team.\n' });
    const answer = await answerPluginRequest(vault, V2, {
      type: 'setBody',
      path: 'Jobs/Acme.md',
      text: 'Great team.\n',
      version,
    });
    expect(answer.status).toBe(200);
    expect(onDisk(vault, 'Jobs/Acme.md')).toBe('---\nstatus: Applied\n---\nGreat team.\n');
  });

  it.each([
    ['a body that would read as properties', 'Plain.\n', '---\nstatus: Applied\n---\n'],
    ['a note whose properties do not read', '---\nstatus: [\n---\nText.\n', 'Other.\n'],
  ])('refuses %s, and writes nothing', async (_, note, text) => {
    const vault = await indexVault({ ...JOBS, 'Jobs/Odd.md': note });
    const { version } = await read(vault, 'Jobs/Odd.md');
    const answer = await answerPluginRequest(vault, V2, { type: 'setBody', path: 'Jobs/Odd.md', text, version });
    expect(answer).toEqual({ status: 422, body: { error: expect.any(String) } });
    expect(onDisk(vault, 'Jobs/Odd.md')).toBe(note);
  });

  it('refuses a note outside the folder, and writes nothing', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V2, {
      type: 'setBody',
      path: 'Private/Diary.md',
      text: 'Gone.',
      version: 'a'.repeat(64),
    });
    expect(answer.status).toBe(404);
    expect(onDisk(vault, 'Private/Diary.md')).toBe(JOBS['Private/Diary.md']);
  });
});

describe('createNote', () => {
  it("creates a note in the plugin's folder, which reads back at the version given", async () => {
    const vault = await indexVault(JOBS);
    const text = '---\ntags: [jobs]\n---\nTo do.\n';
    const answer = await answerPluginRequest(vault, V2, { type: 'createNote', name: 'Été 2027', text });
    expect(onDisk(vault, 'Jobs/Été 2027.md')).toBe(text);
    await vault.rebuild();
    const { version } = await read(vault, 'Jobs/Été 2027.md');
    expect(answer).toEqual({ status: 200, body: { path: 'Jobs/Été 2027.md', version } });
  });

  it('creates the folder when the vault has none yet', async () => {
    const vault = await indexVault(JOBS);
    const plugin = { ...V2, folder: 'Planning/Weeks' };
    const answer = await answerPluginRequest(vault, plugin, { type: 'createNote', name: 'Week', text: '' });
    expect(answer.body).toMatchObject({ path: 'Planning/Weeks/Week.md' });
    expect(onDisk(vault, 'Planning/Weeks/Week.md')).toBe('');
  });

  it.each([
    ['the folder', 'jobs', 'Jobs/New.md'],
    ['a folder above one still to create', 'jobs/Weeks', 'Jobs/Weeks/New.md'],
  ])(
    'writes nothing when %s is spelled otherwise on disk, where the plugin would never read it back',
    async (_, folder, landing) => {
      const vault = await indexVault(JOBS);
      const plugin = { ...V2, folder };
      const answer = await answerPluginRequest(vault, plugin, { type: 'createNote', name: 'New', text: '' });
      expect(answer.status).toBe(404);
      expect(existsSync(join(vault.vaultDir, landing))).toBe(false);
    },
  );

  it('never writes over a note of that name, whatever its case', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V2, { type: 'createNote', name: 'acme', text: 'Mine now.' });
    expect(answer).toEqual({ status: 409, body: { error: expect.any(String) } });
    expect(onDisk(vault, 'Jobs/Acme.md')).toBe(JOBS['Jobs/Acme.md']);
  });

  it.each(['', ' ', '../Private/Plan', 'Old/Plan', '.hidden', 'a:b', 'Plan.md', ' Plan', 'x'.repeat(300)])(
    'refuses the name "%s", which is not one a note can have as it is',
    async (name) => {
      const vault = await indexVault(JOBS);
      const answer = await answerPluginRequest(vault, V2, { type: 'createNote', name, text: 'Text.' });
      expect(answer).toEqual({ status: 400, body: { error: expect.any(String) } });
      expect(existsSync(join(vault.vaultDir, 'Private/Plan.md'))).toBe(false);
    },
  );
});

describe('openWikilink', () => {
  const LINKED = { ...JOBS, 'Jobs/Old/Diary.md': 'Closer.\n', 'Deep/Er/Private.md': 'Far.\n' };

  it.each([
    ['a note of another folder', 'Private', 'Deep/Er/Private.md'],
    ['the part of a note', 'Private#Today', 'Deep/Er/Private.md'],
    ['a note relative to the one that links', './Old/Diary', 'Jobs/Old/Diary.md'],
  ])('finds %s, for Kasten to open', async (_, target, path) => {
    const vault = await indexVault(LINKED);
    const answer = await answerPluginRequest(vault, V2, { type: 'openWikilink', path: 'Jobs/Acme.md', target });
    expect(answer).toEqual({ status: 200, body: { path } });
  });

  it('finds nothing for a link to a note still to write, nor from a note outside the folder', async () => {
    const vault = await indexVault(LINKED);
    const open = (path: string, target: string) =>
      answerPluginRequest(vault, V2, { type: 'openWikilink', path, target });
    expect((await open('Jobs/Acme.md', 'Nowhere')).status).toBe(404);
    expect((await open('Private/Diary.md', 'Acme')).status).toBe(404);
  });
});

describe('a plugin activated on API v1', () => {
  it.each([
    { type: 'setBody', path: 'Jobs/Acme.md', text: 'Rewritten.', version: 'a'.repeat(64) },
    { type: 'createNote', name: 'New', text: 'Text.' },
    { type: 'openWikilink', path: 'Jobs/Acme.md', target: 'Globex' },
  ])('is refused $type, as a request it does not speak', async (request) => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, V1, request);
    expect(answer).toEqual({ status: 400, body: { error: 'invalid plugin request' } });
    expect(existsSync(join(vault.vaultDir, 'Jobs/New.md'))).toBe(false);
  });
});

it('keeps every v1 request for a v2 plugin', async () => {
  const vault = await indexVault(JOBS);
  expect((await answerPluginRequest(vault, V2, { type: 'listNotes' })).status).toBe(200);
  const answer = await answerPluginRequest(vault, V2, {
    type: 'setProperties',
    path: 'Jobs/Acme.md',
    set: { status: 'Applied' },
    expect: { status: 'Spotted' },
  });
  expect(answer.status).toBe(200);
});
