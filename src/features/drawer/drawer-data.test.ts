import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import { toDrawers } from '@/vault-index/drawers';
import { buildGraph } from '@/vault-index/graph-builder';
import { applyGraphSchema, replaceGraph } from '@/vault-index/graph-store';
import { folderView } from './drawer-data';

const db = new Database(':memory:');
const file = (relativePath: string) => ({ relativePath, raw: 'x', mtimeMs: 1 });

beforeAll(() => {
  applyGraphSchema(db);
  replaceGraph(
    db,
    buildGraph(
      [
        file('Index.md'),
        file('Knowledge/Overview.md'),
        file('Knowledge/Architecture/CQRS.md'),
        file('Knowledge/Architecture/Patterns/Repository.md'),
        file('Knowledge/Blind spots.md'),
        file('Knowledge_old/a.md'),
      ],
      toDrawers([{ label: 'Knowledge', folder: 'Knowledge' }]),
    ),
  );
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

  it('returns null for a folder without notes', () => {
    expect(folderView(db, 'Nowhere')).toBeNull();
    expect(folderView(db, 'Knowledge/Arch')).toBeNull();
  });
});
