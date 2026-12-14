import { openDatabase } from '@/vault-index/sqlite';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Drawer } from '@/vault-index/drawers';
import { buildGraph } from '@/vault-index/graph-builder';
import { toDrawers } from '@/vault-index/drawers';
import { applyGraphSchema, replaceGraph } from '@/vault-index/graph-store';
import { rebuildIndex } from '@/vault-index/index-service';
import { loadSettings } from '@/settings/settings';
import { corkboardView, defaultCentre, parseDepth } from './corkboard-data';

const CONFIG = fileURLToPath(new URL('../../../test/fixtures/config.json', import.meta.url));
const CQRS = 'Knowledge/Architecture/CQRS.md';
const db = openDatabase(':memory:');
let drawers: Drawer[];

beforeAll(async () => {
  ({ drawers } = await rebuildIndex(db, await loadSettings(CONFIG)));
});

describe('corkboardView', () => {
  it('pins the centre and its neighbours with their drawer colour and where they lead', () => {
    const view = corkboardView(db, drawers, CQRS, 1);
    expect(view?.centre).toMatchObject({ path: CQRS, title: 'CQRS', noteHref: '/notes/Knowledge/Architecture/CQRS' });
    expect(view?.nodes.map((n) => n.title)).toEqual(['CQRS', 'Repository', 'Blind spots']);
    expect(view?.nodes[2]).toMatchObject({
      key: 'K',
      color: 'var(--color-drawer-2)',
      distance: 1,
      boardHref: '/corkboard/Knowledge/Blind%20spots',
      noteHref: '/notes/Knowledge/Blind%20spots',
    });
    expect(view?.links).toHaveLength(2);
    expect(view?.hidden).toBe(0);
  });

  it('lays the cards out on the server, every card at a place on the board', () => {
    const view = corkboardView(db, drawers, CQRS, 1)!;
    for (const n of view.nodes) {
      expect(n.x).toBeGreaterThanOrEqual(0);
      expect(n.x).toBeLessThanOrEqual(view.board.width);
      expect(n.y).toBeGreaterThanOrEqual(0);
      expect(n.y).toBeLessThanOrEqual(view.board.height);
    }
  });

  it('shows the board at depth 2 only when asked for depth 2, at depth 1 for any other value of the address', () => {
    expect(corkboardView(db, drawers, CQRS, parseDepth('2'))?.depth).toBe(2);
    for (const value of [undefined, '1', '3', 'x', ['2', '1']]) {
      const view = corkboardView(db, drawers, CQRS, parseDepth(value));
      expect(view?.depth).toBe(1);
      expect(view?.nodes[1]?.boardHref).not.toContain('depth');
    }
  });

  it('keeps the depth in the links to other boards', () => {
    expect(corkboardView(db, drawers, CQRS, 2)?.nodes[1]?.boardHref).toBe(
      '/corkboard/Knowledge/Architecture/Repository?depth=2',
    );
  });

  it('lists in its legend only the drawers on the board', () => {
    expect(corkboardView(db, drawers, CQRS, 1)?.legend).toEqual([
      { label: 'Knowledge', key: 'K', color: 'var(--color-drawer-2)' },
    ]);
  });

  it('adds a legend entry for cards in no drawer, only when one is on the board', () => {
    const loose = openDatabase(':memory:');
    applyGraphSchema(loose);
    const looseDrawers = toDrawers([{ label: 'Knowledge', folder: 'Knowledge' }]);
    replaceGraph(
      loose,
      buildGraph(
        [
          { relativePath: 'Knowledge/A.md', raw: '[[Loose]]', mtimeMs: 1, birthtimeMs: 1 },
          { relativePath: 'Loose.md', raw: '', mtimeMs: 1, birthtimeMs: 1 },
          { relativePath: 'Knowledge/B.md', raw: '[[A]]', mtimeMs: 1, birthtimeMs: 1 },
        ],
        looseDrawers,
      ),
    );
    expect(corkboardView(loose, looseDrawers, 'Knowledge/A.md', 1)?.legend).toEqual([
      { label: 'Knowledge', key: 'K', color: 'var(--color-drawer-1)' },
      { label: null, key: '', color: 'var(--color-line)' },
    ]);
    expect(corkboardView(loose, looseDrawers, 'Knowledge/B.md', 1)?.legend).toHaveLength(1);
  });

  it('a note without links is alone, an unknown note has no board', () => {
    expect(corkboardView(db, drawers, 'Inbox/idea.md', 2)?.nodes).toHaveLength(1);
    expect(corkboardView(db, drawers, 'Nowhere.md', 1)).toBeNull();
  });
});

describe('defaultCentre', () => {
  it('is the most cited note, or nothing in a vault without links', () => {
    expect(defaultCentre(db)).toBe(CQRS);
    const empty = openDatabase(':memory:');
    applyGraphSchema(empty);
    expect(defaultCentre(empty)).toBeNull();
  });
});
