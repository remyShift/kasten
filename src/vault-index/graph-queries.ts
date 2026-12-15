import { pluck, type Database, selectAll, selectOne } from './sqlite';

export interface NoteRef {
  path: string;
  title: string;
  drawer: string | null;
}

const REF = 'n.path AS path, n.title AS title, n.drawer AS drawer';
const BY_TITLE = 'n.title COLLATE NOCASE';

/** Notes linking to this one (a note linking to itself does not count). */
export function backlinks(db: Database, path: string): NoteRef[] {
  return selectAll<NoteRef>(
    db.prepare(
      `SELECT DISTINCT ${REF} FROM links l JOIN notes n ON n.path = l.src WHERE l.target_path = ? AND l.src <> ? ORDER BY ${BY_TITLE}`,
    ),
    path,
    path,
  );
}

export function outgoing(db: Database, path: string): NoteRef[] {
  return selectAll<NoteRef>(
    db.prepare(
      `SELECT DISTINCT ${REF} FROM links l JOIN notes n ON n.path = l.target_path WHERE l.src = ? AND l.target_path <> ? ORDER BY ${BY_TITLE}`,
    ),
    path,
    path,
  );
}

export function hubs(db: Database, limit: number): (NoteRef & { count: number })[] {
  return selectAll<NoteRef & { count: number }>(
    db.prepare(
      `SELECT ${REF}, COUNT(DISTINCT l.src) AS count FROM links l JOIN notes n ON n.path = l.target_path
       WHERE l.src <> l.target_path GROUP BY n.path ORDER BY count DESC, ${BY_TITLE} LIMIT ?`,
    ),
    limit,
  );
}

const NO_INCOMING = 'NOT EXISTS (SELECT 1 FROM links i WHERE i.target_path = n.path AND i.src <> n.path)';
const NO_OUTGOING =
  'NOT EXISTS (SELECT 1 FROM links o WHERE o.src = n.path AND o.target_path IS NOT NULL AND o.target_path <> n.path)';

export function noIncoming(db: Database): NoteRef[] {
  return selectAll<NoteRef>(db.prepare(`SELECT ${REF} FROM notes n WHERE ${NO_INCOMING} ORDER BY ${BY_TITLE}`));
}

/** Notes with neither incoming links nor resolved outgoing links. */
export function orphans(db: Database): NoteRef[] {
  return selectAll<NoteRef>(
    db.prepare(`SELECT ${REF} FROM notes n WHERE ${NO_INCOMING} AND ${NO_OUTGOING} ORDER BY ${BY_TITLE}`),
  );
}

export function drawerStats(db: Database): { drawer: string | null; notes: number; words: number }[] {
  return selectAll<{ drawer: string | null; notes: number; words: number }>(
    db.prepare(
      'SELECT drawer, COUNT(*) AS notes, SUM(words) AS words FROM notes GROUP BY drawer ORDER BY notes DESC, drawer',
    ),
  );
}

/** Marks around matched terms in snippets: private-use characters, so they never clash with the note's own text. */
export const HIT_START = '\uE000';
export const HIT_END = '\uE001';

export function searchText(db: Database, query: string, limit: number): (NoteRef & { snippet: string })[] {
  const match = query
    .split(/\s+/)
    .filter(Boolean)
    .map((term) => `"${term.replace(/"/g, '""')}"*`)
    .join(' ');
  if (!match) return [];
  return selectAll<NoteRef & { snippet: string }>(
    db.prepare(
      `SELECT ${REF}, snippet(notes_fts, 2, '${HIT_START}', '${HIT_END}', '…', 12) AS snippet
       FROM notes_fts JOIN notes n ON n.path = notes_fts.path
       WHERE notes_fts MATCH ? ORDER BY bm25(notes_fts, 0.0, 10.0, 1.0) LIMIT ?`,
    ),
    match,
    limit,
  );
}

/** Words shorter than this are mostly articles and pronouns, in any language. */
const MIN_WORD_LENGTH = 3;

/**
 * Notes matching any word of a free-form question, best first. Unlike `searchText`, which wants
 * every term (fit for a search box), a question is full of words no note contains.
 */
export function searchAnyWord(db: Database, question: string, limit: number): string[] {
  const words = [...new Set(question.toLowerCase().split(/[^\p{L}\p{N}]+/u))].filter(
    (w) => w.length >= MIN_WORD_LENGTH,
  );
  if (words.length === 0) return [];
  const match = words.map((w) => `"${w}"*`).join(' OR ');
  return pluck(
    db.prepare('SELECT path FROM notes_fts WHERE notes_fts MATCH ? ORDER BY bm25(notes_fts, 0.0, 10.0, 1.0) LIMIT ?'),
  ).all(match, limit) as string[];
}

export interface NeighbourhoodNote extends NoteRef {
  backlinks: number;
  /** Number of links between this note and the centre (0 for the centre itself). */
  distance: number;
}

export interface NeighbourhoodLink {
  source: string;
  target: string;
  mutual: boolean;
}

export interface Neighbourhood {
  /** The centre first, then the closest and most linked notes. */
  nodes: NeighbourhoodNote[];
  /** Resolved links between the notes shown, one per pair whatever its direction. */
  links: NeighbourhoodLink[];
  /** Notes within reach that the cap left out. */
  hidden: number;
  /** Whether one more link would reach notes this depth does not. */
  deeper: boolean;
}

const BACKLINK_COUNT = '(SELECT COUNT(DISTINCT b.src) FROM links b WHERE b.target_path = n.path AND b.src <> n.path)';

/**
 * The notes within `depth` links of a note, in either direction, and the links between them.
 * At most `limit` notes are kept (the centre always is): the closest first, then the most linked.
 */
export function neighbourhood(db: Database, path: string, depth: number, limit: number): Neighbourhood | null {
  const noteStatement = db.prepare(`SELECT ${REF}, ${BACKLINK_COUNT} AS backlinks FROM notes n WHERE n.path = ?`);
  const noteOf = (notePath: string) => selectOne<NoteRef & { backlinks: number }>(noteStatement, notePath);
  const centre = noteOf(path);
  if (!centre) return null;

  const adjacent = pluck(
    db.prepare(
      `SELECT target_path FROM links WHERE src = @p AND target_path IS NOT NULL AND target_path <> @p
     UNION SELECT src FROM links WHERE target_path = @p AND src <> @p`,
    ),
  );
  const reached = new Map<string, number>([[path, 0]]);
  let frontier = [path];
  for (let distance = 1; distance <= depth && frontier.length > 0; distance++) {
    const next: string[] = [];
    for (const p of frontier) {
      for (const other of adjacent.all({ p }) as string[]) {
        if (reached.has(other)) continue;
        reached.set(other, distance);
        next.push(other);
      }
    }
    frontier = next;
  }
  const deeper = frontier.some((edge) => (adjacent.all({ p: edge }) as string[]).some((other) => !reached.has(other)));

  const around = [...reached]
    .filter(([p]) => p !== path)
    .map(([p, distance]) => ({ ...(noteOf(p) as NoteRef & { backlinks: number }), distance }))
    .sort(
      (a, b) =>
        a.distance - b.distance ||
        b.backlinks - a.backlinks ||
        a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }),
    );
  const nodes = [{ ...centre, distance: 0 }, ...around.slice(0, Math.max(0, limit - 1))];

  return { nodes, links: linksAmong(db, nodes), hidden: around.length - (nodes.length - 1), deeper };
}

export interface FolderBoard {
  nodes: (NoteRef & { backlinks: number })[];
  links: NeighbourhoodLink[];
  hidden: number;
}

/**
 * The notes of a folder and its subfolders (every note for the vault root, `''`) and the links between
 * them: the centre first, kept whatever the cap, then the most linked. Null when the centre is not there.
 */
export function folderBoard(
  db: Database,
  { folder, centre }: { folder: string; centre: string },
  limit: number,
): FolderBoard | null {
  const prefix = folder === '' ? '' : `${folder}/`;
  const inFolder = selectAll<NoteRef & { backlinks: number }>(
    db.prepare(
      `SELECT ${REF}, ${BACKLINK_COUNT} AS backlinks FROM notes n WHERE substr(n.path, 1, length(@prefix)) = @prefix
       ORDER BY backlinks DESC, ${BY_TITLE}, n.path`,
    ),
    { prefix },
  );
  const first = inFolder.find((note) => note.path === centre);
  if (!first) return null;
  const others = inFolder.filter((note) => note !== first).slice(0, Math.max(0, limit - 1));
  const nodes = [first, ...others];
  return { nodes, links: linksAmong(db, nodes), hidden: inFolder.length - nodes.length };
}

export function noteCount(db: Database): number {
  return selectOne<{ count: number }>(db.prepare('SELECT COUNT(*) AS count FROM notes'))?.count ?? 0;
}

/** Resolved links between these notes, one per pair whatever its direction. */
function linksAmong(db: Database, nodes: NoteRef[]): NeighbourhoodLink[] {
  const shown = new Set(nodes.map((note) => note.path));
  const directed = new Set<string>();
  const outgoingOf = pluck(
    db.prepare(
      'SELECT DISTINCT target_path FROM links WHERE src = ? AND target_path IS NOT NULL AND target_path <> src',
    ),
  );
  for (const { path: src } of nodes) {
    for (const target of outgoingOf.all(src) as string[]) if (shown.has(target)) directed.add(`${src}\0${target}`);
  }
  const links: NeighbourhoodLink[] = [];
  const paired = new Set<string>();
  for (const key of directed) {
    const [source = '', target = ''] = key.split('\0');
    const pair = [source, target].sort().join('\0');
    if (paired.has(pair)) continue;
    paired.add(pair);
    links.push({ source, target, mutual: directed.has(`${target}\0${source}`) });
  }
  return links;
}
