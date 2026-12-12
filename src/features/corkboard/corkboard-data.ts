import type Database from 'better-sqlite3';
import { corkboardHref, noteHref } from '@/shared/routes';
import { drawerColor } from '@/shared/ui/drawer-colors';
import type { Drawer } from '@/vault-index/drawers';
import { hubs, neighbourhood } from '@/vault-index/graph-queries';
import { layoutBoard } from './layout';

export type Depth = 1 | 2;

/** Most notes on one board: past this, a hub's board is a ball of string nobody can read. */
export const MAX_CARDS = 40;

export function parseDepth(value: string | string[] | undefined): Depth {
  return value === '2' ? 2 : 1;
}

/** The note the corkboard opens on when none is asked for: the most cited one. */
export function defaultCentre(db: Database.Database): string | null {
  return hubs(db, 1)[0]?.path ?? null;
}

/** What the corkboard shows around a note, from the index only. */
export function corkboardView(db: Database.Database, drawers: Drawer[], path: string, depth: Depth) {
  const hood = neighbourhood(db, path, depth, MAX_CARDS);
  if (!hood) return null;
  const ids = drawers.map((d) => d.id);
  // Laid out here, on the server: the client only draws, and never loads d3.
  const board = layoutBoard({
    nodes: hood.nodes.map((n) => ({ id: n.path, distance: n.distance })),
    links: hood.links,
  });
  const byId = new Map(drawers.map((d) => [d.id, d]));
  const nodes = hood.nodes.map((n) => ({
    ...n,
    ...(board.positions.get(n.path) ?? { x: 0, y: 0 }),
    key: n.drawer ? (byId.get(n.drawer)?.key ?? '') : '',
    color: drawerColor(ids, n.drawer),
    noteHref: noteHref(n.path),
    boardHref: corkboardHref(n.path, depth),
  }));
  const onBoard = new Set(nodes.map((n) => n.drawer));
  return {
    centre: nodes[0],
    nodes,
    links: hood.links,
    board: { width: board.width, height: board.height },
    hidden: hood.hidden,
    depth,
    legend: [
      ...drawers
        .filter((d) => onBoard.has(d.id))
        .map((d) => ({ label: d.label as string | null, key: d.key, color: drawerColor(ids, d.id) })),
      // Cards in no drawer: a null label, named by the page.
      ...(onBoard.has(null) ? [{ label: null, key: '', color: drawerColor(ids, null) }] : []),
    ],
  };
}

export type CorkboardView = NonNullable<ReturnType<typeof corkboardView>>;
export type BoardCard = CorkboardView['nodes'][number];
