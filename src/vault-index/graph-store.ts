import { inTransaction, pluck, type Database } from './sqlite';
import type { Graph } from './graph-builder';

export function applyGraphSchema(db: Database): void {
  db.exec('PRAGMA journal_mode = WAL');
  // The index is rebuilt whole at startup: a cache from an older version is dropped rather than migrated.
  const columns = pluck(db.prepare("SELECT name FROM pragma_table_info('notes')")).all() as string[];
  if (columns.length > 0 && !columns.includes('birthtime_ms')) db.exec('DROP TABLE notes');
  db.exec(`
    CREATE TABLE IF NOT EXISTS notes (
      path TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      folder TEXT NOT NULL,
      drawer TEXT,
      words INTEGER NOT NULL,
      mtime_ms INTEGER NOT NULL,
      birthtime_ms INTEGER NOT NULL,
      properties TEXT NOT NULL DEFAULT '{}'
    );
    CREATE TABLE IF NOT EXISTS links (
      src TEXT NOT NULL,
      target TEXT NOT NULL,
      target_path TEXT,
      embed INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_links_src ON links(src);
    CREATE INDEX IF NOT EXISTS idx_links_target ON links(target_path);
    CREATE VIRTUAL TABLE IF NOT EXISTS notes_fts USING fts5(
      path UNINDEXED, title, body, tokenize = 'unicode61 remove_diacritics 2'
    );
  `);
}

/** Replaces the whole index in one transaction: readers never see a half-built graph. */
export function replaceGraph(db: Database, graph: Graph): void {
  const insertNote = db.prepare(
    'INSERT INTO notes (path, title, folder, drawer, words, mtime_ms, birthtime_ms, properties) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  );
  const insertText = db.prepare('INSERT INTO notes_fts (path, title, body) VALUES (?, ?, ?)');
  const insertLink = db.prepare('INSERT INTO links (src, target, target_path, embed) VALUES (?, ?, ?, ?)');
  inTransaction(db, () => {
    db.exec('DELETE FROM links; DELETE FROM notes; DELETE FROM notes_fts;');
    for (const n of graph.notes) {
      insertNote.run(
        n.path,
        n.title,
        n.folder,
        n.drawer,
        n.words,
        Math.round(n.mtimeMs),
        Math.round(n.birthtimeMs),
        JSON.stringify(n.properties),
      );
      insertText.run(n.path, n.title, n.body);
    }
    for (const [src, links] of graph.links) {
      for (const l of links) insertLink.run(src, l.target, l.targetPath, l.embed ? 1 : 0);
    }
  });
}
