import { inTransaction, pluck, type Database } from './sqlite';
import type { Graph, LinkRecord, NoteRecord } from './graph-builder';

export type RowId = number | bigint;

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
  const insertNote = prepareNoteInsert(db);
  const insertLinks = prepareLinksInsert(db);
  inTransaction(db, () => {
    db.exec('DELETE FROM links; DELETE FROM notes; DELETE FROM notes_fts;');
    for (const note of graph.notes) insertNote(note);
    for (const [src, links] of graph.links) insertLinks(src, links);
  });
}

/**
 * A note's rows in `notes` and `notes_fts` share their rowid: the full-text table cannot be searched
 * by path without reading it whole. Without a rowid given, the note goes after all the others.
 */
export function prepareNoteInsert(db: Database): (note: NoteRecord, rowid?: RowId | null) => void {
  const insertNote = db.prepare(
    `INSERT INTO notes (rowid, path, title, folder, drawer, words, mtime_ms, birthtime_ms, properties)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const insertText = db.prepare('INSERT INTO notes_fts (rowid, path, title, body) VALUES (?, ?, ?, ?)');
  return (note, rowid = null) => {
    const { lastInsertRowid } = insertNote.run(
      rowid,
      note.path,
      note.title,
      note.folder,
      note.drawer,
      note.words,
      Math.round(note.mtimeMs),
      Math.round(note.birthtimeMs),
      JSON.stringify(note.properties),
    );
    insertText.run(lastInsertRowid, note.path, note.title, note.body);
  };
}

export function prepareLinksInsert(db: Database): (src: string, links: LinkRecord[]) => void {
  const insertLink = db.prepare('INSERT INTO links (src, target, target_path, embed) VALUES (?, ?, ?, ?)');
  return (src, links) => {
    for (const link of links) insertLink.run(src, link.target, link.targetPath, link.embed ? 1 : 0);
  };
}
