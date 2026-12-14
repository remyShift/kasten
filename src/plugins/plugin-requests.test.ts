import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { answerPluginRequest } from './plugin-requests';

const JOBS = {
  'Jobs/Jobs.md': '---\ncolumns:\n  - Spotted\n  - Applied\n---\n',
  'Jobs/Acme.md': '---\nstatus: Spotted\nurl: https://acme.test\n---\nNice team.\n',
  'Jobs/Old/Globex.md': '---\nstatus: Applied\n---\n',
  'Private/Diary.md': '---\nstatus: Spotted\n---\nSecret.\n',
  'Jobs.md': 'A note next to the folder, not in it.\n',
};

describe('listNotes', () => {
  it("gives every note of the plugin's folder, sub-folders included, with its properties and modification time", async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, 'Jobs', { type: 'listNotes' });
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
    const answer = await answerPluginRequest(vault, 'Jobs', { type: 'listNotes' });
    expect(answer.body).toMatchObject({ statuses: ['Spotted', 'Applied'] });
  });

  it('leaves out a folder whose name differs only by its case, which SQLite LIKE would match', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, 'jobs', { type: 'listNotes' });
    expect((answer.body as { notes: unknown[] }).notes).toEqual([]);
  });

  it('gives the default columns for a folder with no note yet', async () => {
    const vault = await indexVault(JOBS, { projects: { columns: ['Todo', 'Done'] } });
    const answer = await answerPluginRequest(vault, 'Empty', { type: 'listNotes' });
    expect(answer.body).toEqual({ notes: [], statuses: ['Todo', 'Done'] });
  });
});

describe('readNote', () => {
  it("gives a note of the folder's properties and body", async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, 'Jobs', { type: 'readNote', path: 'Jobs/Acme.md' });
    expect(answer).toEqual({
      status: 200,
      body: { properties: { status: 'Spotted', url: 'https://acme.test' }, body: 'Nice team.\n' },
    });
  });

  it.each(['Private/Diary.md', 'Jobs.md', 'Jobs/../Private/Diary.md', 'Jobs/Missing.md', '/Jobs/Acme.md'])(
    'refuses %s, which is not an indexed note of the folder',
    async (path) => {
      const vault = await indexVault(JOBS);
      const answer = await answerPluginRequest(vault, 'Jobs', { type: 'readNote', path });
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
    const answer = await answerPluginRequest(vault, 'Jobs', request);
    expect(answer).toEqual({ status: 404, body: { error: expect.any(String) } });
  });
});

describe('setProperties', () => {
  it('changes a property through the single writer, dating a new status in the history', async () => {
    const vault = await indexVault(JOBS);
    const answer = await answerPluginRequest(vault, 'Jobs', {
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
    const answer = await answerPluginRequest(vault, 'Jobs', {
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
    const answer = await answerPluginRequest(vault, 'Jobs', {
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
  expect((await answerPluginRequest(vault, 'Jobs', { type: 'deleteNote', path: 'Jobs/Acme.md' })).status).toBe(400);
});
