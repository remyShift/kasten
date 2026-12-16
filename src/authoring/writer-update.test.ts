import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  statSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { InvalidNotePathError, NoteEncodingError, NoteNotFoundError } from './vault-access';
import { contentVersion, NoteConflictError, readForEdit, updateNote } from './writer';

let vault: string;
beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'kasten-update-'));
  mkdirSync(join(vault, 'Inbox'));
  writeFileSync(join(vault, 'Inbox', 'Note.md'), '---\ntags: [a]\n---\nFirst');
});

describe('versions', () => {
  it('gives the same version to the same bytes and another one to any change', async () => {
    writeFileSync(join(vault, 'Inbox', 'Twin.md'), '---\ntags: [a]\n---\nFirst');
    writeFileSync(join(vault, 'Inbox', 'Other.md'), '---\ntags: [a]\n---\nFirsT');
    const version = (await readForEdit(vault, 'Inbox/Note.md')).version;
    expect((await readForEdit(vault, 'Inbox/Twin.md')).version).toBe(version);
    expect((await readForEdit(vault, 'Inbox/Other.md')).version).not.toBe(version);
  });

  it('answers a save with the version the next read gives', async () => {
    const saved = await updateNote(
      vault,
      'Inbox/Note.md',
      'Second',
      (await readForEdit(vault, 'Inbox/Note.md')).version,
    );
    expect((await readForEdit(vault, 'Inbox/Note.md')).version).toBe(saved.version);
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
    expect(await updateNote(vault, 'Inbox/Note.md', 'Second', contentVersion(original))).toEqual({
      version: contentVersion('Second'),
    });
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Second');
  });

  it('refuses when the note changed on disk since it was read, and gives the current content', async () => {
    writeFileSync(join(vault, 'Inbox', 'Note.md'), 'Changed in Obsidian');
    const error = await updateNote(vault, 'Inbox/Note.md', 'Mine', contentVersion(original)).catch((e) => e);
    expect(error).toBeInstanceOf(NoteConflictError);
    expect(error.current).toEqual({ body: 'Changed in Obsidian', version: contentVersion('Changed in Obsidian') });
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Changed in Obsidian');
  });

  // Only a file system with settable birth times (APFS) can keep it: Linux gives a renamed file a new one.
  it.runIf(process.platform === 'darwin')(
    "keeps the note's birth time, so a save does not make an old note a new one (ADR 0026)",
    async () => {
      const note = join(vault, 'Inbox', 'Note.md');
      const longAgo = new Date(2025, 0, 15);
      utimesSync(note, longAgo, longAgo);
      const born = statSync(note).birthtimeMs;
      await updateNote(vault, 'Inbox/Note.md', 'Second', contentVersion(original));
      expect(statSync(note).birthtimeMs).toBe(born);
    },
  );

  it('dates the saved note now, whatever its birth time', async () => {
    const note = join(vault, 'Inbox', 'Note.md');
    const longAgo = new Date(2025, 0, 15);
    utimesSync(note, longAgo, longAgo);
    const saving = Date.now();
    await updateNote(vault, 'Inbox/Note.md', 'Second', contentVersion(original));
    expect(statSync(note).mtimeMs).toBeGreaterThanOrEqual(saving - 1000);
  });

  it('says the note was deleted rather than recreating it', async () => {
    unlinkSync(join(vault, 'Inbox', 'Note.md'));
    await expect(updateNote(vault, 'Inbox/Note.md', 'Mine', contentVersion(original))).rejects.toBeInstanceOf(
      NoteNotFoundError,
    );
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
    const outside = mkdtempSync(join(tmpdir(), 'kasten-outside-'));
    writeFileSync(join(outside, 'Secret.md'), 'secret');
    symlinkSync(outside, join(vault, 'Escape'));
    symlinkSync(join(outside, 'Secret.md'), join(vault, 'Inbox', 'Linked.md'));
    await expect(updateNote(vault, 'Escape/Secret.md', 'x', contentVersion('secret'))).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    await expect(updateNote(vault, 'Inbox/Linked.md', 'x', contentVersion('secret'))).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    await expect(readForEdit(vault, 'Inbox/Linked.md')).rejects.toBeInstanceOf(InvalidNotePathError);
    expect(readFileSync(join(outside, 'Secret.md'), 'utf8')).toBe('secret');
  });

  it('lets only one of simultaneous saves from the same version win, the others conflict', async () => {
    const saves = Array.from({ length: 6 }, (_, i) =>
      updateNote(vault, 'Inbox/Note.md', `Save ${i}`, contentVersion(original)),
    );
    const results = await Promise.allSettled(saves);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    for (const r of results.filter((r) => r.status === 'rejected'))
      expect((r as PromiseRejectedResult).reason).toBeInstanceOf(NoteConflictError);
    expect(readdirSync(join(vault, 'Inbox'))).toEqual(['Note.md']);
  });

  it('refuses a note reached through a symlink that leads into a hidden folder', async () => {
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'workspace.md'), 'hidden');
    symlinkSync('../.obsidian/workspace.md', join(vault, 'Inbox', 'ws.md'));
    await expect(readForEdit(vault, 'Inbox/ws.md')).rejects.toBeInstanceOf(InvalidNotePathError);
    await expect(updateNote(vault, 'Inbox/ws.md', 'x', contentVersion('hidden'))).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    expect(readFileSync(join(vault, '.obsidian', 'workspace.md'), 'utf8')).toBe('hidden');
  });

  it.each([
    ['a NUL character', 'Inbox/No\u0000te.md'],
    ['a name too long for the file system', `Inbox/${'a'.repeat(300)}.md`],
  ])('refuses %s as an invalid path', async (_case, path) => {
    await expect(readForEdit(vault, path)).rejects.toBeInstanceOf(InvalidNotePathError);
    await expect(updateNote(vault, path, 'x', contentVersion(''))).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('refuses a symlink loop as an invalid path', async () => {
    symlinkSync('Loop.md', join(vault, 'Inbox', 'Loop.md'));
    await expect(readForEdit(vault, 'Inbox/Loop.md')).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('refuses to edit a file that is not valid UTF-8, and leaves it untouched', async () => {
    const bytes = Buffer.from([0x61, 0xff, 0xfe, 0x62]);
    writeFileSync(join(vault, 'Inbox', 'Binary.md'), bytes);
    await expect(readForEdit(vault, 'Inbox/Binary.md')).rejects.toBeInstanceOf(NoteEncodingError);
    await expect(
      updateNote(vault, 'Inbox/Binary.md', 'a\uFFFD\uFFFDb', contentVersion('a\uFFFD\uFFFDb')),
    ).rejects.toBeInstanceOf(NoteEncodingError);
    expect(readFileSync(join(vault, 'Inbox', 'Binary.md')).equals(bytes)).toBe(true);
  });

  it('keeps a byte order mark out of the text but on disk', async () => {
    writeFileSync(join(vault, 'Inbox', 'Bom.md'), '\uFEFFWith a BOM');
    const read = await readForEdit(vault, 'Inbox/Bom.md');
    expect(read.body).toBe('With a BOM');
    const saved = await updateNote(vault, 'Inbox/Bom.md', 'Edited', read.version);
    expect(readFileSync(join(vault, 'Inbox', 'Bom.md'), 'utf8')).toBe('\uFEFFEdited');
    expect((await readForEdit(vault, 'Inbox/Bom.md')).version).toBe(saved.version);
  });

  it('writes through a symlink that stays inside the vault, keeping the link', async () => {
    symlinkSync(join(vault, 'Inbox', 'Note.md'), join(vault, 'Alias.md'));
    await updateNote(vault, 'Alias.md', 'Through the alias', contentVersion(original));
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Through the alias');
    expect(readFileSync(join(vault, 'Alias.md'), 'utf8')).toBe('Through the alias');
  });
});
