import { chmodSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { contentVersion, InvalidNotePathError, NoteConflictError, NoteNotFoundError, readForEdit, updateNote } from './writer';

let vault: string;
beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'tiroir-update-'));
  mkdirSync(join(vault, 'Inbox'));
  writeFileSync(join(vault, 'Inbox', 'Note.md'), '---\ntags: [a]\n---\nFirst');
});

describe('contentVersion', () => {
  it('is the sha-256 of the content, so equal contents share a version', () => {
    expect(contentVersion('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    expect(contentVersion('abc')).not.toBe(contentVersion('abd'));
  });
});

describe('readForEdit', () => {
  it('returns the whole file, frontmatter included, and its version', async () => {
    const body = '---\ntags: [a]\n---\nFirst';
    expect(await readForEdit(vault, 'Inbox/Note.md')).toEqual({ body, version: contentVersion(body) });
  });

  it('says when the note does not exist', async () => {
    await expect(readForEdit(vault, 'Inbox/Missing.md')).rejects.toBeInstanceOf(NoteNotFoundError);
  });

  it.each([
    ['a traversal', '../outside.md'],
    ['a hidden folder', '.obsidian/app.md'],
    ['a file that is not a note', 'Inbox/data.json'],
  ])('refuses %s', async (_case, path) => {
    await expect(readForEdit(vault, path)).rejects.toBeInstanceOf(InvalidNotePathError);
  });
});

describe('updateNote', () => {
  const original = '---\ntags: [a]\n---\nFirst';

  it('replaces the note when its version is the one given, and returns the new version', async () => {
    expect(await updateNote(vault, 'Inbox/Note.md', 'Second', contentVersion(original))).toEqual({ version: contentVersion('Second') });
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Second');
  });

  it('refuses when the note changed on disk since it was read, and gives the current content', async () => {
    writeFileSync(join(vault, 'Inbox', 'Note.md'), 'Changed in Obsidian');
    const error = await updateNote(vault, 'Inbox/Note.md', 'Mine', contentVersion(original)).catch((e) => e);
    expect(error).toBeInstanceOf(NoteConflictError);
    expect(error.current).toEqual({ body: 'Changed in Obsidian', version: contentVersion('Changed in Obsidian') });
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Changed in Obsidian');
  });

  it('says the note was deleted rather than recreating it', async () => {
    unlinkSync(join(vault, 'Inbox', 'Note.md'));
    await expect(updateNote(vault, 'Inbox/Note.md', 'Mine', contentVersion(original))).rejects.toBeInstanceOf(NoteNotFoundError);
    expect(readdirSync(join(vault, 'Inbox'))).toEqual([]);
  });

  it('leaves no temporary file behind, written or refused', async () => {
    await updateNote(vault, 'Inbox/Note.md', 'Second', contentVersion(original));
    await updateNote(vault, 'Inbox/Note.md', 'Third', contentVersion(original)).catch(() => {});
    expect(readdirSync(join(vault, 'Inbox'))).toEqual(['Note.md']);
  });

  it('keeps the permissions of the file it replaces', async () => {
    chmodSync(join(vault, 'Inbox', 'Note.md'), 0o600);
    await updateNote(vault, 'Inbox/Note.md', 'Second', contentVersion(original));
    expect(statSync(join(vault, 'Inbox', 'Note.md')).mode & 0o777).toBe(0o600);
  });

  it.each([
    ['a parent traversal', '../outside.md'],
    ['an absolute path', '/tmp/outside.md'],
    ['a hidden folder', '.obsidian/note.md'],
    ['a hidden file', 'Inbox/.note.md'],
    ['a file that is not a note', 'Inbox/script.js'],
  ])('refuses %s', async (_case, path) => {
    await expect(updateNote(vault, path, 'x', contentVersion(''))).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('refuses a note reached through a symlink that leads out of the vault', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'tiroir-outside-'));
    writeFileSync(join(outside, 'Secret.md'), 'secret');
    symlinkSync(outside, join(vault, 'Escape'));
    symlinkSync(join(outside, 'Secret.md'), join(vault, 'Inbox', 'Linked.md'));
    await expect(updateNote(vault, 'Escape/Secret.md', 'x', contentVersion('secret'))).rejects.toBeInstanceOf(InvalidNotePathError);
    await expect(updateNote(vault, 'Inbox/Linked.md', 'x', contentVersion('secret'))).rejects.toBeInstanceOf(InvalidNotePathError);
    await expect(readForEdit(vault, 'Inbox/Linked.md')).rejects.toBeInstanceOf(InvalidNotePathError);
    expect(readFileSync(join(outside, 'Secret.md'), 'utf8')).toBe('secret');
  });

  it('writes through a symlink that stays inside the vault, keeping the link', async () => {
    symlinkSync(join(vault, 'Inbox', 'Note.md'), join(vault, 'Alias.md'));
    await updateNote(vault, 'Alias.md', 'Through the alias', contentVersion(original));
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Through the alias');
    expect(readFileSync(join(vault, 'Alias.md'), 'utf8')).toBe('Through the alias');
  });
});
