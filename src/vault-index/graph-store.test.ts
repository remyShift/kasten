import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { applyGraphSchema, replaceGraph } from './graph-store';

describe('the index schema', () => {
  it('drops a cache written by an older version, whose notes have no properties', () => {
    const db = new Database(':memory:');
    db.exec(
      'CREATE TABLE notes (path TEXT PRIMARY KEY, title TEXT NOT NULL, folder TEXT NOT NULL, drawer TEXT, words INTEGER NOT NULL, mtime_ms INTEGER NOT NULL)',
    );
    applyGraphSchema(db);
    replaceGraph(db, {
      notes: [
        {
          path: 'A.md',
          title: 'A',
          folder: '',
          drawer: null,
          words: 0,
          mtimeMs: 0,
          birthtimeMs: 0,
          body: '',
          properties: { status: 'Todo' },
        },
      ],
      links: new Map(),
    });
    expect(db.prepare('SELECT properties FROM notes').pluck().get()).toBe('{"status":"Todo"}');
  });
});
