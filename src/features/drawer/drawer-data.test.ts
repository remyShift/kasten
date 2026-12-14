import type { Database } from '@/vault-index/sqlite';
import { beforeAll, describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { folderView } from './drawer-data';

let db: Database;

beforeAll(async () => {
  const notes = [
    'Index',
    'Knowledge/Overview',
    'Knowledge/Architecture/CQRS',
    'Knowledge/Architecture/Patterns/Repository',
    'Knowledge/Blind spots',
    'Knowledge_old/a',
  ];
  ({ db } = await indexVault(Object.fromEntries(notes.map((n) => [`${n}.md`, 'x'])), {
    drawers: [{ label: 'Knowledge', folder: 'Knowledge' }],
  }));
});

describe('folderView', () => {
  it('shows the vault root: top-level folders with recursive counts and root notes', () => {
    const view = folderView(db, '');
    expect(view?.subfolders).toEqual([
      { name: 'Knowledge', folder: 'Knowledge', notes: 4 },
      { name: 'Knowledge_old', folder: 'Knowledge_old', notes: 1 },
    ]);
    expect(view?.notes.map((n) => n.title)).toEqual(['Index']);
    expect(view?.breadcrumb).toEqual([]);
  });

  it('shows a nested folder with its breadcrumb and drawer', () => {
    const view = folderView(db, 'Knowledge/Architecture');
    expect(view).toMatchObject({
      folder: 'Knowledge/Architecture',
      drawer: 'Knowledge',
      breadcrumb: [
        { name: 'Knowledge', folder: 'Knowledge' },
        { name: 'Architecture', folder: 'Knowledge/Architecture' },
      ],
      subfolders: [{ name: 'Patterns', folder: 'Knowledge/Architecture/Patterns', notes: 1 }],
    });
    expect(view?.notes.map((n) => n.title)).toEqual(['CQRS']);
  });

  it('sorts notes by title regardless of case', () => {
    expect(folderView(db, 'Knowledge')?.notes.map((n) => n.title)).toEqual(['Blind spots', 'Overview']);
  });

  it('does not take a folder whose name only starts like a drawer for that drawer', () => {
    expect(folderView(db, 'Knowledge_old')?.drawer).toBeNull();
  });

  it('returns null for a folder without notes', () => {
    expect(folderView(db, 'Nowhere')).toBeNull();
    expect(folderView(db, 'Knowledge/Arch')).toBeNull();
  });
});
