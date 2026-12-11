import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { createNote, findExistingNote, InvalidNotePathError, NoteExistsError, noteFileName, noteLockKey } from './writer';

let vault: string;
beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'tiroir-writer-'));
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
    const results = await Promise.allSettled([createNote(vault, 'Inbox/Race.md', 'a'), createNote(vault, 'Inbox/Race.md', 'b')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.find((r) => r.status === 'rejected')?.reason).toBeInstanceOf(NoteExistsError);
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
    const outside = mkdtempSync(join(tmpdir(), 'tiroir-outside-'));
    symlinkSync(outside, join(vault, 'Escape'));
    await expect(createNote(vault, 'Escape/note.md', 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
    expect(readdirSync(outside)).toEqual([]);
  });

  it('reuses an existing folder whose name differs only by case', async () => {
    expect(await createNote(vault, 'inbox/Answer.md', 'x')).toBe('Inbox/Answer.md');
    expect(existsSync(join(vault, 'inbox'))).toBe(false);
  });

  it('writes a long accented title, its temporary file included', async () => {
    const name = noteFileName('한'.repeat(300)) as string;
    expect(await createNote(vault, `Inbox/${name}`, 'x')).toBe(`Inbox/${name}`);
  });

  it('creates missing folders', async () => {
    expect(await createNote(vault, 'Drafts/2026/Answer.md', 'x')).toBe('Drafts/2026/Answer.md');
    expect(readFileSync(join(vault, 'Drafts', '2026', 'Answer.md'), 'utf8')).toBe('x');
  });
});

describe('findExistingNote', () => {
  it('finds a note whatever the case of its folders and name', async () => {
    expect(await findExistingNote(vault, 'inbox/EXISTING.md')).toBe('Inbox/Existing.md');
  });

  it('returns null when nothing matches or the path is not a note path', async () => {
    expect(await findExistingNote(vault, 'Inbox/Missing.md')).toBeNull();
    expect(await findExistingNote(vault, 'Nowhere/Existing.md')).toBeNull();
    expect(await findExistingNote(vault, '../Existing.md')).toBeNull();
  });
});

describe('noteFileName', () => {
  it('strips the characters Obsidian refuses in file names and keeps accents', () => {
    expect(noteFileName('Qu\'est-ce que CQRS ? [notes] #ddd a/b\\c:d*e"f<g>h|i^j')).toBe("Qu'est-ce que CQRS notes ddd abcdefghij.md");
    expect(noteFileName('Café à Séoul')).toBe('Café à Séoul.md');
  });

  it('fits the file name in 255 bytes, cutting between characters', () => {
    for (const title of ['é'.repeat(300), '한'.repeat(300), '😀'.repeat(300)]) {
      const name = noteFileName(title) as string;
      expect(Buffer.byteLength(name, 'utf8')).toBeLessThanOrEqual(255);
      expect(name).not.toContain('\uFFFD');
      expect([...name.replace(/\.md$/, '')].every((c) => c === title[0] || c === [...title][0])).toBe(true);
    }
  });

  it('drops control characters and a trailing .md', () => {
    expect(noteFileName('a\u0000b\u001fc\u007f')).toBe('abc.md');
    expect(noteFileName('Foo.md')).toBe('Foo.md');
    expect(noteFileName('Foo.MD')).toBe('Foo.md');
  });

  it('does not make a hidden file and needs something left', () => {
    expect(noteFileName('...Notes')).toBe('Notes.md');
    expect(noteFileName(' ?? ')).toBeNull();
  });
});

describe('noteLockKey', () => {
  it('is the same for paths that only differ by letter case or Unicode form, as on a case-insensitive disk', () => {
    expect(noteLockKey('/vault/Inbox/Idée.md')).toBe(noteLockKey('/vault/inbox/IDÉE.md'));
    expect(noteLockKey('/vault/Inbox/a.md')).not.toBe(noteLockKey('/vault/Inbox/b.md'));
  });
});
