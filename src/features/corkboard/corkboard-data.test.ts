import Database from 'better-sqlite3';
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
const db = new Database(':memory:');
let drawers: Drawer[];

beforeAll(async () => {
  ({ drawers } = await rebuildIndex(db, await loadSettings(CONFIG)));
});

describe('parseDepth', () => {
  it('reads depth 2 when asked, depth 1 otherwise', () => {
    expect(parseDepth('2')).toBe(2);
    for (const value of [undefined, '1', '3', 'x', ['2', '1']]) expect(parseDepth(value)).toBe(1);
  });
});

describe('corkboardView', () => {
  it('pins the centre and its neighbours with their drawer colour and where they lead', () => {
    const view = corkboardView(db, drawers, CQRS, 1);
    expect(view?.centre).toMatchObject({ path: CQRS, title: 'CQRS', noteHref: '/notes/Knowledge/Architecture/CQRS' });
    expect(view?.nodes.map((n) => n.title)).toEqual(['CQRS', 'Repository', 'Blind spots']);
    expect(view?.nodes[2]).toMatchObject({
      key: 'K',
      color: 'var(--accent)',
      distance: 1,
      boardHref: '/corkboard/Knowledge/Blind%20spots',
      noteHref: '/notes/Knowledge/Blind%20spots',
    });
    expect(view?.links).toHaveLength(2);
    expect(view?.hidden).toBe(0);
  });

  it('lays the cards out on the server, the centre in the middle of the board', () => {
    const view = corkboardView(db, drawers, CQRS, 1);
    expect(view?.nodes[0]).toMatchObject({ x: view!.board.width / 2, y: view!.board.height / 2 });
    for (const n of view!.nodes) expect(Number.isFinite(n.x) && Number.isFinite(n.y)).toBe(true);
  });

  it('keeps the depth in the links to other boards', () => {
    expect(corkboardView(db, drawers, CQRS, 2)?.nodes[1].boardHref).toBe('/corkboard/Knowledge/Architecture/Repository?depth=2');
  });

  it('lists in its legend only the drawers on the board', () => {
    expect(corkboardView(db, drawers, CQRS, 1)?.legend).toEqual([{ label: 'Knowledge', key: 'K', color: 'var(--accent)' }]);
  });

  it('adds a legend entry for cards in no drawer, only when one is on the board', () => {
    const loose = new Database(':memory:');
    applyGraphSchema(loose);
    const looseDrawers = toDrawers([{ label: 'Knowledge', folder: 'Knowledge' }]);
    replaceGraph(
      loose,
      buildGraph(
        [
          { relativePath: 'Knowledge/A.md', raw: '[[Loose]]', mtimeMs: 1 },
          { relativePath: 'Loose.md', raw: '', mtimeMs: 1 },
          { relativePath: 'Knowledge/B.md', raw: '[[A]]', mtimeMs: 1 },
        ],
        looseDrawers,
      ),
    );
    expect(corkboardView(loose, looseDrawers, 'Knowledge/A.md', 1)?.legend).toEqual([
      { label: 'Knowledge', key: 'K', color: 'var(--accent)' },
      { label: null, key: '', color: 'var(--line)' },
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
    const empty = new Database(':memory:');
    applyGraphSchema(empty);
    expect(defaultCentre(empty)).toBeNull();
  });
});
