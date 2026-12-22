import type { Database } from '@/vault-index/sqlite';
import { drawerColor } from '@/shared/ui/drawer-colors';
import type { Drawer } from '@/vault-index/drawers';
import {
  folderBoard,
  hubs,
  neighbourhood,
  noteCount,
  type NeighbourhoodLink,
  type NoteRef,
} from '@/vault-index/graph-queries';
import type { Board, BoardInput } from './layout';

/**
 * What the board holds around its centre: the notes `depth` links away, or the notes of its folder
 * `depth - 1` folders up; `all` is the whole vault either way.
 */
export interface Scope {
  by: 'links' | 'folders';
  depth: number | 'all';
}

type Level = { by: 'links'; depth: number } | { by: 'folders'; folder: string } | { by: 'vault' };

/** Most notes on one board: past this, even pins no longer move smoothly under the hand (ADR 0034). */
export const MAX_NOTES = 2000;

const ALL = 'all';
/** The deepest board of links an address names: past it, the whole vault. */
const DEEPEST = 999;
const POSITIVE_INTEGER = /^[1-9]\d*$/;

export function parseScope(by: string | string[] | undefined, depth: string | string[] | undefined): Scope {
  return { by: by === 'folders' ? 'folders' : 'links', depth: parseDepth(depth) };
}

function parseDepth(depth: string | string[] | undefined): Scope['depth'] {
  if (depth === ALL) return ALL;
  if (typeof depth !== 'string' || !POSITIVE_INTEGER.test(depth)) return 1;
  return Number(depth) > DEEPEST ? 1 : Number(depth);
}

/** The note the corkboard opens on when none is asked for: the most cited one. */
export function defaultCentre(db: Database): string | null {
  return hubs(db, 1)[0]?.path ?? null;
}

/** What the caller of `corkboardView` decides: where its links lead, and how a board is laid out (ADR 0042). */
export interface CorkboardHost {
  noteHref: (path: string) => string;
  boardHref: (path: string, scope: Scope) => string;
  layout: (input: BoardInput) => Board;
}

export function corkboardView(
  index: { db: Database; drawers: Drawer[] },
  { path, scope }: { path: string; scope: Scope },
  host: CorkboardHost,
) {
  const gathered =
    scope.by === 'links' && scope.depth !== ALL
      ? linksOf(index.db, path, scope.depth)
      : folderOf(index.db, path, scope);
  if (!gathered) return null;
  const board = host.layout({
    nodes: gathered.nodes.map((note) => ({ id: note.path, distance: note.distance })),
    links: gathered.links,
  });
  const nodes = dressed(gathered.nodes, { drawers: index.drawers, board, boardScope: gathered.boardScope, host });
  const [centre] = nodes;
  if (!centre) return null;
  const to = (target: Scope | null) => (target ? host.boardHref(path, target) : null);
  return {
    centre,
    nodes,
    links: gathered.links,
    board: { width: board.width, height: board.height, spacing: board.spacing },
    hidden: gathered.hidden,
    scope,
    level: gathered.level,
    wider: to(gathered.wider),
    narrower: to(gathered.narrower),
    vault: gathered.level.by === 'vault' ? null : to({ by: scope.by, depth: ALL }),
    modes: {
      links: host.boardHref(path, { by: 'links', depth: 1 }),
      folders: host.boardHref(path, { by: 'folders', depth: 1 }),
    },
    legend: legendOf(index.drawers, nodes),
  };
}

export type CorkboardView = NonNullable<ReturnType<typeof corkboardView>>;
export type BoardCard = CorkboardView['nodes'][number];

interface Gathered {
  nodes: (NoteRef & { backlinks: number; distance: number | null })[];
  links: NeighbourhoodLink[];
  hidden: number;
  level: Level;
  wider: Scope | null;
  narrower: Scope | null;
  /** Where a card leads, recentred: the same scope around it. */
  boardScope: (note: string) => Scope;
}

function linksOf(db: Database, path: string, depth: number): Gathered | null {
  const hood = neighbourhood(db, path, depth, MAX_NOTES);
  if (!hood) return null;
  return {
    ...hood,
    level: { by: 'links', depth },
    wider: widerLinks(db, depth, hood),
    narrower: depth > 1 ? { by: 'links', depth: depth - 1 } : null,
    boardScope: () => ({ by: 'links', depth }),
  };
}

/** One link further, or the whole vault once links reach no further note, unless they reach them all. */
function widerLinks(
  db: Database,
  depth: number,
  hood: { nodes: unknown[]; hidden: number; deeper: boolean },
): Scope | null {
  if (hood.deeper) return { by: 'links', depth: depth < DEEPEST ? depth + 1 : ALL };
  return hood.nodes.length + hood.hidden === noteCount(db) ? null : { by: 'links', depth: ALL };
}

/** A board of folders keeps its folder when it recentres on another of its notes. */
function folderOf(db: Database, path: string, scope: Scope): Gathered | null {
  const above = foldersAbove(path);
  const depth = scope.depth === ALL ? above.length : Math.min(scope.depth, above.length);
  const folder = above[depth - 1] ?? '';
  const board = folderBoard(db, { folder, centre: path }, MAX_NOTES);
  if (!board) return null;
  const depthOf = (note: string) => (scope.depth === ALL ? ALL : foldersAbove(note).indexOf(folder) + 1);
  return {
    ...board,
    nodes: board.nodes.map((note) => ({ ...note, distance: null })),
    level: folder === '' ? { by: 'vault' } : { by: 'folders', folder },
    wider: folder === '' ? null : { by: scope.by, depth: depth + 1 },
    // The whole vault reached by links narrows by links, which `depth=all` no longer counts: none here.
    narrower: scope.by === 'folders' && depth > 1 ? { by: 'folders', depth: depth - 1 } : null,
    boardScope: (note) => ({ by: scope.by, depth: depthOf(note) }),
  };
}

/** The folder of a note, then each folder above it, up to the vault root (`''`). */
function foldersAbove(path: string): string[] {
  const segments = path.split('/').slice(0, -1);
  return segments.map((_, up) => segments.slice(0, segments.length - up).join('/')).concat('');
}

function dressed(
  nodes: Gathered['nodes'],
  context: { drawers: Drawer[]; board: Board; boardScope: Gathered['boardScope']; host: CorkboardHost },
) {
  const ids = context.drawers.map((drawer) => drawer.id);
  const byId = new Map(context.drawers.map((drawer) => [drawer.id, drawer]));
  return nodes.map((note) => ({
    ...note,
    ...(context.board.positions.get(note.path) ?? { x: 0, y: 0 }),
    key: note.drawer ? (byId.get(note.drawer)?.key ?? '') : '',
    color: drawerColor(ids, note.drawer),
    noteHref: context.host.noteHref(note.path),
    boardHref: context.host.boardHref(note.path, context.boardScope(note.path)),
  }));
}

function legendOf(drawers: Drawer[], nodes: { drawer: string | null }[]) {
  const ids = drawers.map((drawer) => drawer.id);
  const onBoard = new Set(nodes.map((note) => note.drawer));
  return [
    ...drawers
      .filter((drawer) => onBoard.has(drawer.id))
      .map((drawer) => ({ label: drawer.label as string | null, key: drawer.key, color: drawerColor(ids, drawer.id) })),
    // Cards in no drawer: a null label, named by the page.
    ...(onBoard.has(null) ? [{ label: null, key: '', color: drawerColor(ids, null) }] : []),
  ];
}
