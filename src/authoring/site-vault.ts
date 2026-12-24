import { readFile } from 'node:fs/promises';
import { resolveVaultPath } from '@/shared/resolve-vault-path';
import type { NoteEditingAccess } from './vault-access';
import { createBase, createNote, findExistingNote, NoteConflictError, readForEdit, updateNote } from './writer';

/** The site's access to its vault: every write goes through the single writer (ADR 0002, 0040). */
export function siteVault(vaultDir: string): NoteEditingAccess {
  return {
    readNote: (path) => readNote(vaultDir, path),
    readForEdit: async (path) => (await readForEdit(vaultDir, path)).body,
    changeNote: (path, change) => changeNote(vaultDir, path, change),
    createNote: (path, text) => createNote(vaultDir, path, text),
    createBase: (path, text) => createBase(vaultDir, path, text),
    findPath: (path) => findExistingNote(vaultDir, path),
  };
}

async function readNote(vaultDir: string, path: string): Promise<string | null> {
  const file = resolveVaultPath(vaultDir, path);
  if (!file) return null;
  const content = await readFile(file, 'utf8').catch(() => null);
  return content?.replace(/^\uFEFF/, '') ?? null;
}

type Change = (text: string) => string;

/** A note that changed between the read and the write (an edit landing in those milliseconds) is read again, once. */
async function changeNote(vaultDir: string, path: string, change: Change): Promise<void> {
  try {
    await changeNoteAsRead(vaultDir, path, change);
  } catch (error) {
    if (!(error instanceof NoteConflictError)) throw error;
    await changeNoteAsRead(vaultDir, path, change);
  }
}

async function changeNoteAsRead(vaultDir: string, path: string, change: Change): Promise<void> {
  const note = await readForEdit(vaultDir, path);
  const changed = change(note.body);
  if (changed !== note.body) await updateNote(vaultDir, path, changed, note.version);
}
