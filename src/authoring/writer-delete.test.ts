import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { InvalidNotePathError, NoteNotFoundError } from './vault-access';
import { contentVersion, deleteNote, NoteConflictError } from './writer';

// The system trash of the machine running the tests is left alone: the call is recorded instead.
const toSystemTrash = vi.hoisted(() => vi.fn<(paths: string[], options: { glob: boolean }) => Promise<void>>());
vi.mock('trash', () => ({ default: toSystemTrash }));

const CONTENT = '---\nstatus: To do\n---\nDraft.';
let vault: string;
beforeEach(() => {
  toSystemTrash.mockReset().mockResolvedValue(undefined);
  vault = mkdtempSync(join(tmpdir(), 'kasten-delete-'));
  mkdirSync(join(vault, 'Projects', 'Site'), { recursive: true });
  writeFileSync(join(vault, 'Projects', 'Site', 'Draft.md'), CONTENT);
});

const version = contentVersion(CONTENT);
const draft = () => join(vault, 'Projects', 'Site', 'Draft.md');

describe('deleteNote', () => {
  it('hands the note to the system trash, by its path read literally, when Obsidian does so', async () => {
    writeFileSync(join(vault, 'Projects', 'Site', '*.md'), 'a name globbing would widen');
    await deleteNote(
      vault,
      { path: 'Projects/Site/*.md', version: contentVersion('a name globbing would widen') },
      'system',
    );
    expect(toSystemTrash).toHaveBeenCalledWith([expect.stringMatching(/Projects\/Site\/\*\.md$/)], { glob: false });
  });

  it("moves the note into the vault's .trash, keeping its name, when Obsidian keeps its own trash", async () => {
    await deleteNote(vault, { path: 'Projects/Site/Draft.md', version }, 'local');
    expect(existsSync(draft())).toBe(false);
    expect(readFileSync(join(vault, '.trash', 'Draft.md'), 'utf8')).toBe(CONTENT);
    expect(toSystemTrash).not.toHaveBeenCalled();
  });

  it('numbers a name already taken in .trash, so nothing there is overwritten', async () => {
    mkdirSync(join(vault, '.trash'));
    writeFileSync(join(vault, '.trash', 'Draft.md'), 'older');
    writeFileSync(join(vault, '.trash', 'Draft 1.md'), 'older still');
    await deleteNote(vault, { path: 'Projects/Site/Draft.md', version }, 'local');
    expect(readdirSync(join(vault, '.trash')).toSorted()).toEqual(['Draft 1.md', 'Draft 2.md', 'Draft.md']);
    expect(readFileSync(join(vault, '.trash', 'Draft 2.md'), 'utf8')).toBe(CONTENT);
    expect(readFileSync(join(vault, '.trash', 'Draft.md'), 'utf8')).toBe('older');
  });

  it('removes the note for good when Obsidian keeps no trash', async () => {
    await deleteNote(vault, { path: 'Projects/Site/Draft.md', version }, 'none');
    expect(existsSync(draft())).toBe(false);
    expect(existsSync(join(vault, '.trash'))).toBe(false);
    expect(toSystemTrash).not.toHaveBeenCalled();
  });

  it('refuses a note changed since it was read, answering with what the disk holds now', async () => {
    writeFileSync(draft(), `${CONTENT}\nEdited in Obsidian.`);
    const refused = await deleteNote(vault, { path: 'Projects/Site/Draft.md', version }, 'none').catch(
      (error) => error,
    );
    expect(refused).toBeInstanceOf(NoteConflictError);
    expect((refused as NoteConflictError).current.body).toBe(`${CONTENT}\nEdited in Obsidian.`);
    expect(existsSync(draft())).toBe(true);
  });

  it('refuses a note already gone, a path outside the vault or in a hidden folder, and a link out of it', async () => {
    await expect(deleteNote(vault, { path: 'Projects/Site/Gone.md', version }, 'none')).rejects.toBeInstanceOf(
      NoteNotFoundError,
    );
    await expect(deleteNote(vault, { path: '../Draft.md', version }, 'none')).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'Draft.md'), CONTENT);
    await expect(deleteNote(vault, { path: '.obsidian/Draft.md', version }, 'none')).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    const outside = mkdtempSync(join(tmpdir(), 'kasten-outside-'));
    writeFileSync(join(outside, 'Secret.md'), CONTENT);
    symlinkSync(join(outside, 'Secret.md'), join(vault, 'Projects', 'Site', 'Secret.md'));
    await expect(deleteNote(vault, { path: 'Projects/Site/Secret.md', version }, 'none')).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    expect(existsSync(join(outside, 'Secret.md'))).toBe(true);
  });
});
