import { mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidNotePathError, NoteExistsError } from './vault-access';
import { createBase, createNote } from './writer';

let vault: string;
beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'kasten-writer-'));
  mkdirSync(join(vault, 'Inbox'));
  writeFileSync(join(vault, 'Inbox', 'Existing.md'), 'keep me');
});

describe('createNote', () => {
  it('writes a new note and returns its vault path', async () => {
    expect(await createNote(vault, 'Inbox/Answer.md', 'Body')).toBe('Inbox/Answer.md');
    expect(readFileSync(join(vault, 'Inbox', 'Answer.md'), 'utf8')).toBe('Body');
  });

  it('never overwrites an existing note, whatever its case', async () => {
    await expect(createNote(vault, 'Inbox/Existing.md', 'new')).rejects.toBeInstanceOf(NoteExistsError);
    await expect(createNote(vault, 'Inbox/existing.md', 'new')).rejects.toBeInstanceOf(NoteExistsError);
    expect(readFileSync(join(vault, 'Inbox', 'Existing.md'), 'utf8')).toBe('keep me');
  });

  it('lets only one of two simultaneous writes of the same note win', async () => {
    const results = await Promise.allSettled([
      createNote(vault, 'Inbox/Race.md', 'a'),
      createNote(vault, 'Inbox/Race.md', 'b'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')?.reason).toBeInstanceOf(NoteExistsError);
  });

  it('lets only one of two simultaneous writes win when their names differ only by case or Unicode form, as on a case-insensitive disk', async () => {
    const results = await Promise.allSettled([
      createNote(vault, 'Inbox/Idée.md', 'a'),
      createNote(vault, 'inbox/IDE\u0301E.md', 'b'),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')?.reason).toBeInstanceOf(NoteExistsError);
    expect(readdirSync(join(vault, 'Inbox')).sort()).toHaveLength(2);
  });

  it('leaves no temporary file behind', async () => {
    await createNote(vault, 'Inbox/Clean.md', 'x');
    await createNote(vault, 'Inbox/Clean.md', 'y').catch(() => {});
    expect(readdirSync(join(vault, 'Inbox')).sort()).toEqual(['Clean.md', 'Existing.md']);
  });

  it.each([
    ['a parent traversal', '../outside.md'],
    ['a traversal in the middle', 'Inbox/../../outside.md'],
    ['an absolute path', '/tmp/outside.md'],
    ['a hidden folder', '.obsidian/note.md'],
    ['a hidden file', 'Inbox/.note.md'],
    ['an empty segment', 'Inbox//note.md'],
    ['a current-folder segment', 'Inbox/./note.md'],
    ['a Windows traversal with backslashes', 'a\\..\\..\\outside.md'],
    ['an empty path', ''],
    ['a file that is not a note', 'Inbox/script.js'],
  ])('refuses %s', async (_case, path) => {
    await expect(createNote(vault, path, 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('refuses a name too long for the file system as an invalid path', async () => {
    await expect(createNote(vault, `Inbox/${'é'.repeat(200)}.md`, 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
    await expect(createNote(vault, `${'a'.repeat(300)}/note.md`, 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('refuses a folder that leads out of the vault through a symlink', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'kasten-outside-'));
    symlinkSync(outside, join(vault, 'Escape'));
    await expect(createNote(vault, 'Escape/note.md', 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
    expect(readdirSync(outside)).toEqual([]);
  });

  it('reuses an existing folder whose name differs only by case', async () => {
    expect(await createNote(vault, 'inbox/Answer.md', 'x')).toBe('Inbox/Answer.md');
    // Read the names on disk: on a case-insensitive disk (macOS), `inbox` "exists" as soon as `Inbox` does.
    expect(readdirSync(vault).filter((name) => name.toLowerCase() === 'inbox')).toEqual(['Inbox']);
  });

  it('writes a long accented name, its temporary file included', async () => {
    const name = `${'한'.repeat(80)}.md`;
    expect(await createNote(vault, `Inbox/${name}`, 'x')).toBe(`Inbox/${name}`);
  });

  it('creates missing folders', async () => {
    expect(await createNote(vault, 'Drafts/2026/Answer.md', 'x')).toBe('Drafts/2026/Answer.md');
    expect(readFileSync(join(vault, 'Drafts', '2026', 'Answer.md'), 'utf8')).toBe('x');
  });
});

describe('createBase', () => {
  it('writes a new Bases file next to the notes and returns its vault path', async () => {
    expect(await createBase(vault, 'Projects/Site/Site.base', 'views: []\n')).toBe('Projects/Site/Site.base');
    expect(readFileSync(join(vault, 'Projects', 'Site', 'Site.base'), 'utf8')).toBe('views: []\n');
  });

  it('never overwrites an existing Bases file, whatever its case', async () => {
    writeFileSync(join(vault, 'Inbox', 'Board.base'), 'mine');
    await expect(createBase(vault, 'Inbox/board.base', 'new')).rejects.toBeInstanceOf(NoteExistsError);
    expect(readFileSync(join(vault, 'Inbox', 'Board.base'), 'utf8')).toBe('mine');
  });

  it.each([
    ['a note', 'Inbox/Board.md'],
    ['any other file', 'Inbox/Board.json'],
    ['a hidden folder', '.obsidian/Board.base'],
    ['a parent traversal', '../Board.base'],
  ])('refuses %s', async (_case, path) => {
    await expect(createBase(vault, path, 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('is not a way to write a Bases file through createNote', async () => {
    await expect(createNote(vault, 'Inbox/Board.base', 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
  });
});
