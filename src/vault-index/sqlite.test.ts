import { describe, expect, it } from 'vitest';
import { inTransaction, openDatabase, pluck, selectAll, selectOne } from './sqlite';

function withRows() {
  const db = openDatabase(':memory:');
  db.exec("CREATE TABLE notes (path TEXT, words INTEGER); INSERT INTO notes VALUES ('a.md', 3), ('b.md', 5);");
  return db;
}

describe('selectAll and selectOne', () => {
  it('give the rows as their columns name them', () => {
    const db = withRows();
    expect(selectAll<{ path: string }>(db.prepare('SELECT path FROM notes WHERE words > ?'), 1)).toEqual([
      { path: 'a.md' },
      { path: 'b.md' },
    ]);
    expect(selectOne<{ words: number }>(db.prepare('SELECT words FROM notes WHERE path = ?'), 'a.md')).toEqual({
      words: 3,
    });
    expect(selectOne(db.prepare('SELECT words FROM notes WHERE path = ?'), 'missing.md')).toBeUndefined();
  });
});

describe('pluck', () => {
  it('gives the first column of every row', () => {
    expect(pluck(withRows().prepare('SELECT path, words FROM notes ORDER BY path')).all()).toEqual(['a.md', 'b.md']);
  });

  it('gives the first column of the first row, or undefined when there is none', () => {
    const words = pluck(withRows().prepare('SELECT words FROM notes WHERE path = ?'));
    expect(words.get('b.md')).toBe(5);
    expect(words.get('missing.md')).toBeUndefined();
  });

  it('binds named parameters', () => {
    expect(pluck(withRows().prepare('SELECT path FROM notes WHERE words > @min')).all({ min: 4 })).toEqual(['b.md']);
  });
});

describe('inTransaction', () => {
  it('keeps every change once the work is done', () => {
    const db = withRows();
    inTransaction(db, () => {
      db.exec('DELETE FROM notes');
      db.exec("INSERT INTO notes VALUES ('c.md', 1)");
    });
    expect(pluck(db.prepare('SELECT path FROM notes')).all()).toEqual(['c.md']);
  });

  it('keeps none of them when the work throws, and passes the error on', () => {
    const db = withRows();
    const failure = new Error('disk full');
    expect(() =>
      inTransaction(db, () => {
        db.exec('DELETE FROM notes');
        throw failure;
      }),
    ).toThrow(failure);
    expect(pluck(db.prepare('SELECT path FROM notes ORDER BY path')).all()).toEqual(['a.md', 'b.md']);
  });
});
