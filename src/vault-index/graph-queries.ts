import type Database from 'better-sqlite3';

export interface NoteRef {
  path: string;
  title: string;
  drawer: string | null;
}

const REF = 'n.path AS path, n.title AS title, n.drawer AS drawer';
const BY_TITLE = 'n.title COLLATE NOCASE';

/** Notes linking to this one (a note linking to itself does not count). */
export function backlinks(db: Database.Database, path: string): NoteRef[] {
  return db
    .prepare(`SELECT DISTINCT ${REF} FROM links l JOIN notes n ON n.path = l.src WHERE l.target_path = ? AND l.src <> ? ORDER BY ${BY_TITLE}`)
    .all(path, path) as NoteRef[];
}

export function outgoing(db: Database.Database, path: string): NoteRef[] {
  return db
    .prepare(`SELECT DISTINCT ${REF} FROM links l JOIN notes n ON n.path = l.target_path WHERE l.src = ? AND l.target_path <> ? ORDER BY ${BY_TITLE}`)
    .all(path, path) as NoteRef[];
}

export function hubs(db: Database.Database, limit: number): (NoteRef & { count: number })[] {
  return db
    .prepare(
      `SELECT ${REF}, COUNT(DISTINCT l.src) AS count FROM links l JOIN notes n ON n.path = l.target_path
       WHERE l.src <> l.target_path GROUP BY n.path ORDER BY count DESC, ${BY_TITLE} LIMIT ?`,
    )
    .all(limit) as (NoteRef & { count: number })[];
}

const NO_INCOMING = 'NOT EXISTS (SELECT 1 FROM links i WHERE i.target_path = n.path AND i.src <> n.path)';
const NO_OUTGOING = 'NOT EXISTS (SELECT 1 FROM links o WHERE o.src = n.path AND o.target_path IS NOT NULL AND o.target_path <> n.path)';

/** Notes nobody links to. */
export function noIncoming(db: Database.Database): NoteRef[] {
  return db.prepare(`SELECT ${REF} FROM notes n WHERE ${NO_INCOMING} ORDER BY ${BY_TITLE}`).all() as NoteRef[];
}

/** Notes with neither incoming links nor resolved outgoing links. */
export function orphans(db: Database.Database): NoteRef[] {
  return db.prepare(`SELECT ${REF} FROM notes n WHERE ${NO_INCOMING} AND ${NO_OUTGOING} ORDER BY ${BY_TITLE}`).all() as NoteRef[];
}

export function drawerStats(db: Database.Database): { drawer: string | null; notes: number; words: number }[] {
  return db
    .prepare('SELECT drawer, COUNT(*) AS notes, SUM(words) AS words FROM notes GROUP BY drawer ORDER BY notes DESC, drawer')
    .all() as { drawer: string | null; notes: number; words: number }[];
}

/** Marks around matched terms in snippets: private-use characters, so they never clash with the note's own text. */
export const HIT_START = '\uE000';
export const HIT_END = '\uE001';

export function searchText(db: Database.Database, query: string, limit: number): (NoteRef & { snippet: string })[] {
  const match = query
    .split(/\s+/)
    .filter(Boolean)
    .map((term) => `"${term.replace(/"/g, '""')}"*`)
    .join(' ');
  if (!match) return [];
  return db
    .prepare(
      `SELECT ${REF}, snippet(notes_fts, 2, '${HIT_START}', '${HIT_END}', '…', 12) AS snippet
       FROM notes_fts JOIN notes n ON n.path = notes_fts.path
       WHERE notes_fts MATCH ? ORDER BY bm25(notes_fts, 0.0, 10.0, 1.0) LIMIT ?`,
    )
    .all(match, limit) as (NoteRef & { snippet: string })[];
}
