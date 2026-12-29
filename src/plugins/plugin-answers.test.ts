import { beforeEach, describe, expect, it } from 'vitest';
import type { NoteEditingAccess } from '@/authoring/vault-access';
import { NoteEncodingError, NoteExistsError, NoteNotFoundError } from '@/authoring/vault-access';
import { indexVault } from '@/testing/temp-vault';
import { answerPlugin, type PluginAnswering, type PluginRequest } from './plugin-answers';

const JOBS = {
  'Jobs/Acme.md': '---\nstatus: Spotted\n---\nNice team.\n',
  'Jobs/Latin.md': 'Read by the index, not UTF-8 for the vault.\n',
  'Private/Diary.md': 'Secret.\n',
};
const V1 = { folder: 'Jobs', apiVersion: 1 };
const V2 = { folder: 'Jobs', apiVersion: 2 };

function vaultInMemory(files: Map<string, string>): NoteEditingAccess {
  const readForEdit = async (path: string) => {
    if (path === 'Jobs/Latin.md') throw new NoteEncodingError(path);
    const text = files.get(path);
    if (text === undefined) throw new NoteNotFoundError(path);
    return text;
  };
  const create = async (path: string, text: string) => {
    if (files.has(path)) throw new NoteExistsError(path);
    files.set(path, text);
    return path;
  };
  return {
    readNote: async (path) => files.get(path) ?? null,
    readForEdit,
    changeNote: async (path, change) => void files.set(path, change(await readForEdit(path))),
    createNote: create,
    createBase: create,
    findPath: async (path) => ([...files.keys()].some((file) => file.startsWith(`${path}/`)) ? path : null),
  };
}

let files: Map<string, string>;
let answering: PluginAnswering;
const ask = (request: PluginRequest, plugin = V2) => answerPlugin(answering, plugin, request);

beforeEach(async () => {
  const { db, settings } = await indexVault(JOBS);
  files = new Map(Object.entries(JOBS));
  answering = {
    db,
    settings,
    dateFormat: 'DD-MM-YYYY',
    vault: vaultInMemory(files),
    versionOf: (body) => `version of ${body}`,
  };
});

describe('a plugin answered over a vault the caller gives (ADR 0049)', () => {
  it('lists the notes of its folder and changes their properties there', async () => {
    expect(await ask({ type: 'listNotes' })).toMatchObject({ status: 200, body: { notes: [{}, {}] } });
    const change = { set: { status: 'Applied' }, expect: { status: 'Spotted' } };
    const answer = await ask({ type: 'setProperties', path: 'Jobs/Acme.md', ...change });
    expect(answer).toEqual({ status: 200, body: { ok: true } });
    expect(files.get('Jobs/Acme.md')).toContain('status: Applied');
    expect(await ask({ type: 'setProperties', path: 'Jobs/Acme.md', ...change })).toMatchObject({
      status: 409,
      body: { properties: { status: 'Applied' } },
    });
  });

  it("dates a new status in the vault's format, and says which it is (ADR 0053)", async () => {
    expect(await ask({ type: 'listNotes' })).toMatchObject({ body: { dateFormat: 'DD-MM-YYYY' } });
    await ask({ type: 'setProperties', path: 'Jobs/Acme.md', set: { status: 'Sent' }, expect: { status: 'Spotted' } });
    expect(files.get('Jobs/Acme.md')).toMatch(/\n  - \d{2}-\d{2}-\d{4} Sent\n/);
    answering = { ...answering, dateFormat: 'D MMMM YYYY' };
    expect(await ask({ type: 'listNotes' }), 'the one its histories are dated in').toMatchObject({
      body: { dateFormat: 'YYYY-MM-DD' },
    });
  });

  it("replaces a body still at the version read, a version being what the caller's own function gives", async () => {
    expect(await ask({ type: 'readNote', path: 'Jobs/Acme.md' })).toEqual({
      status: 200,
      body: { properties: { status: 'Spotted' }, body: 'Nice team.\n', version: 'version of Nice team.\n' },
    });
    const replace = {
      type: 'setBody',
      path: 'Jobs/Acme.md',
      text: 'Left.\n',
      version: 'version of Nice team.\n',
    } as const;
    expect(await ask(replace)).toEqual({ status: 200, body: { version: 'version of Left.\n' } });
    expect(files.get('Jobs/Acme.md')).toBe('---\nstatus: Spotted\n---\nLeft.\n');
    expect(await ask(replace)).toEqual({ status: 409, body: { body: 'Left.\n', version: 'version of Left.\n' } });
  });

  it('creates a note in its folder, never over another', async () => {
    const created = { status: 200, body: { path: 'Jobs/Week.md', version: 'version of Mon' } };
    expect(await ask({ type: 'createNote', name: 'Week', text: 'Mon' })).toEqual(created);
    expect(await ask({ type: 'createNote', name: 'Week', text: 'Tue' })).toMatchObject({ status: 409 });
    expect(files.get('Jobs/Week.md')).toBe('Mon');
  });

  it.each([
    ['a note outside its folder', 'Private/Diary.md', 404],
    ['a note that is not UTF-8', 'Jobs/Latin.md', 422],
  ])('refuses to read or to change %s', async (_, path, status) => {
    expect(await ask({ type: 'readNote', path })).toMatchObject({ status });
    expect(await ask({ type: 'setBody', path, text: 'Gone.', version: '' })).toMatchObject({ status });
  });

  it('answers a note the vault no longer has with a 404', async () => {
    files.delete('Jobs/Acme.md');
    expect(await ask({ type: 'readNote', path: 'Jobs/Acme.md' })).toMatchObject({ status: 404 });
  });

  it('gives a v1 plugin no version, and refuses it the requests of v2', async () => {
    expect(await ask({ type: 'readNote', path: 'Jobs/Acme.md' }, V1)).toEqual({
      status: 200,
      body: { properties: { status: 'Spotted' }, body: 'Nice team.\n' },
    });
    expect(await ask({ type: 'createNote', name: 'Week', text: '' }, V1)).toEqual({
      status: 400,
      body: { error: 'invalid plugin request' },
    });
    expect(files.has('Jobs/Week.md')).toBe(false);
  });
});
