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
  const links = linksAmong(nodes, targetsOfEach(db, nodes));
  return { nodes, links, hidden: around.length - (nodes.length - 1), deeper };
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
  const targetsOf = targetsAround(db, prefix);
  const backlinksOf = citationsIn(targetsOf);
  const inFolder = selectAll<NoteRef>(
    db.prepare(
      `SELECT ${REF} FROM notes n WHERE substr(n.path, 1, length(@prefix)) = @prefix ORDER BY ${BY_TITLE}, n.path`,
    ),
    { prefix },
  )
    .map((note) => ({ ...note, backlinks: backlinksOf.get(note.path) ?? 0 }))
    .sort((left, right) => right.backlinks - left.backlinks);
  const first = inFolder.find((note) => note.path === centre);
  if (!first) return null;
  const others = inFolder.filter((note) => note !== first).slice(0, Math.max(0, limit - 1));
  const nodes = [first, ...others];
  return { nodes, links: linksAmong(nodes, targetsOf), hidden: inFolder.length - nodes.length };
}

/** The notes each note links to, itself left out, in the order it first names them. */
type Targets = Map<string, Set<string>>;

/** The links from or to the notes under `prefix`, read at once: a query per note takes twice as long on a vault. */
function targetsAround(db: Database, prefix: string): Targets {
  const links = selectAll<{ source: string; target: string }>(
    db.prepare(
      `SELECT src AS source, target_path AS target FROM links
       WHERE target_path <> src
         AND (substr(src, 1, length(@prefix)) = @prefix OR substr(target_path, 1, length(@prefix)) = @prefix)
       ORDER BY rowid`,
    ),
    { prefix },
  );
  const targetsOf: Targets = new Map();
  for (const { source, target } of links) {
    const targets = targetsOf.get(source);
    if (targets) targets.add(target);
    else targetsOf.set(source, new Set([target]));
  }
  return targetsOf;
}

/** How many notes link to each note. */
function citationsIn(targetsOf: Targets): Map<string, number> {
  const citations = new Map<string, number>();
  for (const targets of targetsOf.values())
    for (const target of targets) citations.set(target, (citations.get(target) ?? 0) + 1);
  return citations;
}

export function noteCount(db: Database): number {
  return selectOne<{ count: number }>(db.prepare('SELECT COUNT(*) AS count FROM notes'))?.count ?? 0;
}

/** Resolved links between these notes, one per pair whatever its direction: from the note that comes first. */
function linksAmong(nodes: NoteRef[], targetsOf: Targets): NeighbourhoodLink[] {
  const placeOf = new Map(nodes.map((note, place) => [note.path, place]));
  return nodes.flatMap(({ path: source }, place) =>
    [...(targetsOf.get(source) ?? [])].flatMap((target) => {
      const targetPlace = placeOf.get(target);
      if (targetPlace === undefined) return [];
      const mutual = targetsOf.get(target)?.has(source) ?? false;
      return mutual && targetPlace < place ? [] : [{ source, target, mutual }];
    }),
  );
}

function targetsOfEach(db: Database, nodes: NoteRef[]): Targets {
  const outgoingOf = pluck(
    db.prepare(
      'SELECT DISTINCT target_path FROM links WHERE src = ? AND target_path IS NOT NULL AND target_path <> src',
    ),
  );
  return new Map(nodes.map(({ path }) => [path, new Set(outgoingOf.all(path) as string[])]));
}
