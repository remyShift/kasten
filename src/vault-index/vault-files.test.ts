import { readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { noteView } from '@/features/note/note-data';
import { backlinks, outgoing, searchText } from './graph-queries';
import { creationTimeMs } from './vault-files';
import { indexFolder, indexVault, tempVault, type IndexedVault } from '@/testing/temp-vault';

const isIndexed = async ({ db, vaultDir }: IndexedVault, path: string) => (await noteView(db, vaultDir, path)) !== null;

describe('which files of the vault are read', () => {
  let vault: IndexedVault;

  beforeAll(async () => {
    vault = await indexVault(
      {
        'Knowledge/CQRS.md': 'Visible note.',
        'Knowledge/.draft.md': 'A dotfile.',
        'Knowledge/.cache/hidden.md': 'Inside a dot-folder.',
        '.obsidian/workspace.md': 'Obsidian settings.',
        '.trash/Deleted.md': 'Thrown away.',
        '.obsidian/icon.png': 'png',
        'Images/diagram.png': 'png',
        'Images/notes.txt': 'txt',
        'Templates/Daily.md': '{{date}}',
        'Templates/Images/logo.png': 'png',
        'Archive/Old.md': 'Archived.',
        'Archive/Deep/Older.md': 'Archived deeper.',
        'Inbox/idea.md': 'Excluded by its own path.',
        'Inbox/keep.md': 'Kept beside it.',
      },
      { exclude: ['Templates/**', 'Archive/', 'Inbox/idea.md'] },
    );
  });

  it('indexes the visible notes only', async () => {
    expect(vault.count).toBe(2);
    expect(await isIndexed(vault, 'Knowledge/CQRS.md')).toBe(true);
    expect(await isIndexed(vault, 'Inbox/keep.md')).toBe(true);
  });

  it('skips hidden folders and dotfiles', async () => {
    for (const path of [
      'Knowledge/.draft.md',
      'Knowledge/.cache/hidden.md',
      '.obsidian/workspace.md',
      '.trash/Deleted.md',
    ]) {
      expect(await isIndexed(vault, path)).toBe(false);
    }
    expect(searchText(vault.db, 'thrown', 5)).toEqual([]);
  });

  it('skips excluded paths, by glob, by folder and by file', async () => {
    for (const path of ['Templates/Daily.md', 'Archive/Old.md', 'Archive/Deep/Older.md', 'Inbox/idea.md']) {
      expect(await isIndexed(vault, path)).toBe(false);
    }
  });

  it('lists the visible attachments, not the hidden or excluded ones', () => {
    expect(vault.attachments).toEqual(['Images/diagram.png', 'Images/notes.txt']);
  });

  it('lists the notes the settings exclude, still skipping hidden ones', () => {
    expect(vault.excludedNotes).toEqual([
      'Archive/Deep/Older.md',
      'Archive/Old.md',
      'Inbox/idea.md',
      'Templates/Daily.md',
    ]);
  });

  it('reads every visible note when nothing is excluded', async () => {
    const all = await indexFolder(vault.vaultDir);
    expect(all.count).toBe(6);
    expect(all.excludedNotes).toEqual([]);
    expect(all.attachments).toEqual(['Images/diagram.png', 'Images/notes.txt', 'Templates/Images/logo.png']);
  });
});

describe('symbolic links in the vault', () => {
  it('are skipped, files and folders alike, as they could point outside the vault', async () => {
    const outside = tempVault({
      'secret.md': 'Outside the vault.',
      'secret.png': 'png',
      'Folder/inner.md': 'Also outside.',
    });
    const dir = tempVault({ 'real.md': 'Inside.' });
    symlinkSync(join(outside, 'secret.md'), join(dir, 'linked.md'));
    symlinkSync(join(outside, 'secret.png'), join(dir, 'linked.png'));
    symlinkSync(join(outside, 'Folder'), join(dir, 'Linked folder'));
    const vault = await indexFolder(dir);
    expect(vault.count).toBe(1);
    expect(vault.attachments).toEqual([]);
    expect(searchText(vault.db, 'outside', 5)).toEqual([]);
  });
});

describe('Unicode file names', () => {
  it('a decomposed file name is reached by a composed link', async () => {
    const vault = await indexVault({
      ['Notes/Café.md'.normalize('NFD')]: 'Coffee.',
      'Notes/Menu.md': `See [[${'Café'.normalize('NFC')}]].`,
    });
    expect(readdirSync(join(vault.vaultDir, 'Notes'))).toContain('Café.md'.normalize('NFD'));
    expect(outgoing(vault.db, 'Notes/Menu.md').map((n) => n.title)).toEqual(['Café'.normalize('NFC')]);
    expect(backlinks(vault.db, 'Notes/Café.md'.normalize('NFC')).map((n) => n.title)).toEqual(['Menu']);
  });
});

describe('creationTimeMs', () => {
  it('takes the birth time, which a later edit does not move', () => {
    expect(creationTimeMs({ birthtimeMs: 1_000, mtimeMs: 5_000 })).toBe(1_000);
  });

  it('takes the modification time when the birth time is later: a copy that kept its dates', () => {
    expect(creationTimeMs({ birthtimeMs: 9_000, mtimeMs: 5_000 })).toBe(5_000);
  });

  it('takes the modification time when the file system keeps no birth time', () => {
    expect(creationTimeMs({ birthtimeMs: 0, mtimeMs: 5_000 })).toBe(5_000);
  });
});
