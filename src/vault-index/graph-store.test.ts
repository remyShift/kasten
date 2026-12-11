import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { buildGraph } from './graph-builder';
import { applyGraphSchema, replaceGraph } from './graph-store';

describe('replaceGraph', () => {
  it('replaces the whole content', () => {
    const db = new Database(':memory:');
    applyGraphSchema(db);
    replaceGraph(db, buildGraph([{ relativePath: 'A.md', raw: '[[B]]', mtimeMs: 1 }, { relativePath: 'B.md', raw: 'b', mtimeMs: 1 }], []));
    replaceGraph(db, buildGraph([{ relativePath: 'C.md', raw: 'c', mtimeMs: 1 }], []));
    expect(db.prepare('SELECT path FROM notes').pluck().all()).toEqual(['C.md']);
    expect(db.prepare('SELECT COUNT(*) FROM links').pluck().get()).toBe(0);
    expect(db.prepare('SELECT COUNT(*) FROM notes_fts').pluck().get()).toBe(1);
  });
});
