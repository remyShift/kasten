import { beforeAll, describe, expect, it } from 'vitest';
import { corkboardHref, noteHref } from '@/shared/routes';
import { indexVault, type IndexedVault } from '@/testing/temp-vault';
import { corkboardView, defaultCentre, MAX_NOTES, parseScope, type Scope } from './corkboard-data';
import { layoutBoard } from './layout';

const CQRS = 'Knowledge/Architecture/CQRS.md';
const LINKS: Scope = { by: 'links', depth: 1 };
const FOLDERS: Scope = { by: 'folders', depth: 1 };
let vault: IndexedVault;

beforeAll(async () => {
  vault = await indexVault({
    [CQRS]: '[[Repository]] [[Blind spots]]',
    'Knowledge/Architecture/Repository.md': '[[CQRS]]',
    'Knowledge/Architecture/Event.md': 'No links.',
    'Knowledge/Blind spots.md': '[[CQRS]] [[Far]]',
    'Knowledge/Far.md': '[[Farther]]',
    'Journal/Farther.md': 'The end of the line.',
    'Inbox/idea.md': 'Alone.',
    'Loose.md': '[[CQRS]]',
  });
});

const SITE = { noteHref, boardHref: corkboardHref, layout: layoutBoard };
const view = (path: string, scope: Scope, index = vault) => corkboardView(index, { path, scope }, SITE);
const titles = (board: ReturnType<typeof view>) => board?.nodes.map((note) => note.title);

describe('a board of links', () => {
  it('pins the centre and its neighbours with their drawer colour and where they lead', () => {
    const board = view(CQRS, LINKS);
    expect(board?.centre).toMatchObject({ path: CQRS, title: 'CQRS', noteHref: '/notes/Knowledge/Architecture/CQRS' });
    expect(titles(board)).toEqual(['CQRS', 'Blind spots', 'Repository', 'Loose']);
    expect(board?.nodes.find((note) => note.title === 'Blind spots')).toMatchObject({
      key: 'K',
      color: expect.stringMatching(/^var\(--color-drawer-\d\)$/),
      distance: 1,
      boardHref: '/corkboard/Knowledge/Blind%20spots',
      noteHref: '/notes/Knowledge/Blind%20spots',
    });
    expect(board?.links).toHaveLength(3);
    expect(board?.hidden).toBe(0);
    expect(board?.level).toEqual({ by: 'links', depth: 1 });
  });

  it('takes its links and its layout from its caller', () => {
    const board = corkboardView(
      vault,
      { path: CQRS, scope: { by: 'links', depth: 2 } },
      {
        noteHref: (path) => `note:${path}`,
        boardHref: (path, { by, depth }) => `board:${path}:${by}:${depth}`,
        layout: ({ nodes }) => ({
          width: 10,
          height: 20,
          spacing: 3,
          positions: new Map(nodes.map((node, at) => [node.id, { x: at, y: 0 }])),
        }),
      },
    );
    expect(board?.centre).toMatchObject({ x: 0, noteHref: `note:${CQRS}`, boardHref: `board:${CQRS}:links:2` });
    expect(board?.board).toEqual({ width: 10, height: 20, spacing: 3 });
    expect(board?.narrower).toBe(`board:${CQRS}:links:1`);
    expect(board?.modes.folders).toBe(`board:${CQRS}:folders:1`);
  });

  it('lays the cards out, every card on the board', () => {
    const board = view(CQRS, LINKS)!;
    for (const note of board.nodes) {
      expect(note.x).toBeGreaterThanOrEqual(0);
      expect(note.x).toBeLessThanOrEqual(board.board.width);
      expect(note.y).toBeGreaterThanOrEqual(0);
      expect(note.y).toBeLessThanOrEqual(board.board.height);
    }
    expect(board.board.spacing).toBeGreaterThan(0);
  });

  it('goes one link further at a time, then to the whole vault once links reach no further note', () => {
    expect(view(CQRS, LINKS)?.wider).toBe('/corkboard/Knowledge/Architecture/CQRS?depth=2');
    expect(titles(view(CQRS, { by: 'links', depth: 3 }))).toContain('Farther');
    expect(view(CQRS, { by: 'links', depth: 2 })?.wider).toBe('/corkboard/Knowledge/Architecture/CQRS?depth=3');
    expect(view(CQRS, { by: 'links', depth: 3 })?.wider).toBe('/corkboard/Knowledge/Architecture/CQRS?depth=all');
    expect(view(CQRS, { by: 'links', depth: 3 })?.narrower).toBe('/corkboard/Knowledge/Architecture/CQRS?depth=2');
    expect(view(CQRS, LINKS)?.narrower).toBeNull();
  });

  it('turns to the whole vault past the deepest depth an address can name', async () => {
    const chain = await indexVault(
      Object.fromEntries(
        Array.from({ length: 1003 }, (_, at) => [`Day ${at}.md`, at === 0 ? '' : `[[Day ${at - 1}]]`]),
      ),
    );
    expect(view('Day 0.md', { by: 'links', depth: 999 }, chain)?.wider).toBe('/corkboard/Day%200?depth=all');
    expect(view('Day 0.md', { by: 'links', depth: 998 }, chain)?.wider).toBe('/corkboard/Day%200?depth=999');
  }, 60_000);

  it('keeps its depth in the links to other boards', () => {
    expect(view(CQRS, { by: 'links', depth: 2 })?.nodes[1]?.boardHref).toBe(
      '/corkboard/Knowledge/Blind%20spots?depth=2',
    );
  });

  it('lists in its legend only the drawers on the board, and cards in no drawer once one is there', () => {
    expect(view('Knowledge/Architecture/Repository.md', LINKS)?.legend).toEqual([
      { label: 'Knowledge', key: 'K', color: expect.any(String) },
    ]);
    expect(view(CQRS, LINKS)?.legend.map((entry) => entry.label)).toEqual(['Knowledge', null]);
  });

  it('a note without links is alone, an unknown note has no board', () => {
    expect(view('Inbox/idea.md', { by: 'links', depth: 2 })?.nodes).toHaveLength(1);
    expect(view('Nowhere.md', LINKS)).toBeNull();
    expect(view('Nowhere.md', FOLDERS)).toBeNull();
  });
});

describe('a board of folders', () => {
  it("holds the centre's folder: its notes, linked or not, and the links between them", () => {
    const board = view(CQRS, FOLDERS);
    expect(titles(board)).toEqual(['CQRS', 'Repository', 'Event']);
    expect(board?.links).toHaveLength(1);
    expect(board?.nodes.every((note) => note.distance === null)).toBe(true);
    expect(board?.level).toEqual({ by: 'folders', folder: 'Knowledge/Architecture' });
  });

  it('goes up one folder at a time, to the vault root, which holds every note', () => {
    expect(view(CQRS, FOLDERS)?.wider).toBe('/corkboard/Knowledge/Architecture/CQRS?by=folders&depth=2');
    const parent = view(CQRS, { by: 'folders', depth: 2 });
    expect(parent?.level).toEqual({ by: 'folders', folder: 'Knowledge' });
    expect(titles(parent)).toHaveLength(5);
    expect(parent?.narrower).toBe('/corkboard/Knowledge/Architecture/CQRS?by=folders');
    const root = view(CQRS, { by: 'folders', depth: 3 });
    expect(root?.level).toEqual({ by: 'vault' });
    expect(root?.nodes).toHaveLength(8);
    expect(root?.wider).toBeNull();
    expect(view(CQRS, { by: 'folders', depth: 9 })?.level).toEqual({ by: 'vault' });
  });

  it('keeps its folder when it recentres on another of its notes', () => {
    const parent = view(CQRS, { by: 'folders', depth: 2 });
    expect(parent?.nodes.find((note) => note.title === 'Far')?.boardHref).toBe('/corkboard/Knowledge/Far?by=folders');
    expect(parent?.nodes.find((note) => note.title === 'Repository')?.boardHref).toBe(
      '/corkboard/Knowledge/Architecture/Repository?by=folders&depth=2',
    );
  });

  it('a note at the root of the vault starts on the whole vault', () => {
    expect(view('Loose.md', FOLDERS)?.level).toEqual({ by: 'vault' });
  });
});

describe('the whole vault', () => {
  it('holds every note from either mode, and offers no way wider', () => {
    for (const by of ['links', 'folders'] as const) {
      const board = view(CQRS, { by, depth: 'all' });
      expect(board?.level).toEqual({ by: 'vault' });
      expect(board?.nodes).toHaveLength(8);
      expect(board?.centre.path).toBe(CQRS);
      expect(board?.vault).toBeNull();
      expect(board?.wider).toBeNull();
      expect(board?.narrower).toBe(
        by === 'folders' ? '/corkboard/Knowledge/Architecture/CQRS?by=folders&depth=2' : null,
      );
      expect(board?.nodes.find((note) => note.title === 'Far')?.boardHref).toBe(
        `/corkboard/Knowledge/Far?${by === 'folders' ? 'by=folders&' : ''}depth=all`,
      );
    }
  });

  it('is the same board whichever note is its centre', () => {
    const at = (centre: string) =>
      Object.fromEntries(
        view(centre, { by: 'links', depth: 'all' })!.nodes.map((note) => [note.path, [note.x, note.y]]),
      );
    expect(at('Loose.md')).toEqual(at(CQRS));
  });

  it('is one step away from any narrower board, which offers both modes', () => {
    expect(view(CQRS, LINKS)?.vault).toBe('/corkboard/Knowledge/Architecture/CQRS?depth=all');
    expect(view(CQRS, FOLDERS)?.vault).toBe('/corkboard/Knowledge/Architecture/CQRS?by=folders&depth=all');
    expect(view(CQRS, LINKS)?.modes).toEqual({
      links: '/corkboard/Knowledge/Architecture/CQRS',
      folders: '/corkboard/Knowledge/Architecture/CQRS?by=folders',
    });
  });

  it('keeps the centre and the most linked notes past the cap, and counts the others', async () => {
    const crowd = await indexVault(
      Object.fromEntries(
        Array.from({ length: MAX_NOTES + 5 }, (_, at) => [`Crowd/Note ${at}.md`, at === 0 ? '' : '[[Note 0]]']),
      ),
    );
    const board = view('Crowd/Note 7.md', { by: 'links', depth: 'all' }, crowd);
    expect(board?.nodes).toHaveLength(MAX_NOTES);
    expect(board?.hidden).toBe(5);
    expect(titles(board)?.slice(0, 2)).toEqual(['Note 7', 'Note 0']);
  }, 60_000);
});

describe('the address of a board', () => {
  it('reads the mode and the depth, links at depth 1 for anything else', () => {
    expect(parseScope(undefined, undefined)).toEqual({ by: 'links', depth: 1 });
    expect(parseScope('folders', '3')).toEqual({ by: 'folders', depth: 3 });
    expect(parseScope(undefined, 'all')).toEqual({ by: 'links', depth: 'all' });
    for (const depth of ['0', '-1', 'x', '1.5', '1000', ['2', '1']])
      expect(parseScope(undefined, depth)).toEqual({ by: 'links', depth: 1 });
    expect(parseScope('tags', '2')).toEqual({ by: 'links', depth: 2 });
  });
});

describe('defaultCentre', () => {
  it('is the most cited note, or nothing in a vault without links', async () => {
    expect(defaultCentre(vault.db)).toBe(CQRS);
    expect(defaultCentre((await indexVault({ 'A.md': 'No links.' })).db)).toBeNull();
  });
});
