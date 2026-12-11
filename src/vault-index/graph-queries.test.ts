import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import { toDrawers } from './drawers';
import { buildGraph } from './graph-builder';
import { applyGraphSchema, replaceGraph } from './graph-store';
import { backlinks, drawerStats, HIT_END, HIT_START, hubs, neighbourhood, noIncoming, orphans, outgoing, searchAnyWord, searchText } from './graph-queries';

const K = 'Knowledge/';
const db = new Database(':memory:');

beforeAll(() => {
  applyGraphSchema(db);
  replaceGraph(
    db,
    buildGraph(
      [
        { relativePath: `${K}CQRS.md`, raw: 'Split reads from writes. [[Repository]] [[CQRS]]', mtimeMs: 1 },
        { relativePath: `${K}Repository.md`, raw: 'See [[CQRS]] and again [[CQRS]].', mtimeMs: 1 },
        { relativePath: `${K}DTO.md`, raw: 'Transfer object. [[CQRS]]', mtimeMs: 1 },
        { relativePath: `${K}Alone.md`, raw: 'Nobody links to me.', mtimeMs: 1 },
        { relativePath: 'Logs/hot.md', raw: 'Café [[Ghost]]', mtimeMs: 1 },
      ],
      toDrawers([{ label: 'Knowledge', folder: 'Knowledge' }, { label: 'Logs', folder: 'Logs' }]),
    ),
  );
});

describe('graph queries', () => {
  it('backlinks: distinct notes pointing here, excluding the note itself', () => {
    expect(backlinks(db, `${K}CQRS.md`).map((n) => n.title)).toEqual(['DTO', 'Repository']);
  });

  it('outgoing: resolved links, excluding the note itself', () => {
    expect(outgoing(db, `${K}CQRS.md`).map((n) => n.title)).toEqual(['Repository']);
  });

  it('hubs: sorted by number of distinct linking notes', () => {
    expect(hubs(db, 2)).toEqual([
      { path: `${K}CQRS.md`, title: 'CQRS', drawer: 'Knowledge', count: 2 },
      { path: `${K}Repository.md`, title: 'Repository', drawer: 'Knowledge', count: 1 },
    ]);
  });

  it('orphans: no incoming and no resolved outgoing link', () => {
    expect(orphans(db).map((n) => n.title)).toEqual(['Alone', 'hot']);
  });

  it('noIncoming: nobody links to them', () => {
    expect(noIncoming(db).map((n) => n.title)).toEqual(['Alone', 'DTO', 'hot']);
  });

  it('drawerStats: notes and words per drawer', () => {
    expect(drawerStats(db)).toEqual([
      { drawer: 'Knowledge', notes: 4, words: 18 },
      { drawer: 'Logs', notes: 1, words: 2 },
    ]);
  });

  it('full-text search ignores case and accents and matches prefixes', () => {
    const results = searchText(db, 'cafe', 5);
    expect(results.map((r) => r.title)).toEqual(['hot']);
    expect(results[0].snippet).toContain(`${HIT_START}Café${HIT_END}`);
  });

  it('full-text search survives any user input', () => {
    for (const query of ['"', "c'est (un) test", 'AND OR NOT', '*', 'NEAR(a b)', '   ', 'a:b']) {
      expect(() => searchText(db, query, 5)).not.toThrow();
    }
  });
});

describe('searchAnyWord', () => {
  it('finds notes matching any word of a question, best match first', () => {
    expect(searchAnyWord(db, "qu'est-ce que j'ai noté sur transfer et writes ?", 5)).toEqual([`${K}DTO.md`, `${K}CQRS.md`]);
  });

  it('ignores words too short to mean anything and survives any input', () => {
    expect(searchAnyWord(db, 'a de "', 5)).toEqual([]);
    expect(() => searchAnyWord(db, 'NEAR(a b) AND OR * a:b', 5)).not.toThrow();
  });
});

describe('neighbourhood', () => {
  const G = 'Graph/';
  const graph = new Database(':memory:');
  const titles = (n: { nodes: { title: string }[] } | null) => n?.nodes.map((x) => x.title);
  const pairs = (n: { links: { source: string; target: string }[] } | null) =>
    n?.links.map((l) => [l.source, l.target].map((p) => p.slice(G.length, -3)).sort().join('-')).sort();

  beforeAll(() => {
    applyGraphSchema(graph);
    replaceGraph(
      graph,
      buildGraph(
        [
          { relativePath: `${G}A.md`, raw: '[[B]] [[E]] [[A]] [[B]]', mtimeMs: 1 },
          { relativePath: `${G}B.md`, raw: '[[C]] [[Ghost]] [[A]]', mtimeMs: 1 },
          { relativePath: `${G}C.md`, raw: '[[A]] [[D]]', mtimeMs: 1 },
          { relativePath: `${G}D.md`, raw: 'End of the line.', mtimeMs: 1 },
          { relativePath: `${G}E.md`, raw: 'Leaf.', mtimeMs: 1 },
          { relativePath: `${G}F.md`, raw: '[[A]] [[B]]', mtimeMs: 1 },
          { relativePath: `${G}Lone.md`, raw: 'Nothing here.', mtimeMs: 1 },
        ],
        toDrawers([{ label: 'Graph', folder: 'Graph' }]),
      ),
    );
  });

  it('depth 1: the centre first, then its neighbours in both directions, most linked first', () => {
    const n = neighbourhood(graph, `${G}A.md`, 1, 40);
    expect(n?.nodes[0]).toEqual({ path: `${G}A.md`, title: 'A', drawer: 'Graph', backlinks: 3, distance: 0 });
    expect(titles(n)).toEqual(['A', 'B', 'C', 'E', 'F']);
    expect(n?.nodes.find((x) => x.title === 'B')).toMatchObject({ backlinks: 2, distance: 1 });
    expect(n?.hidden).toBe(0);
  });

  it('links between shown notes, resolved only, once per pair, self-links left out', () => {
    const n = neighbourhood(graph, `${G}A.md`, 1, 40);
    expect(pairs(n)).toEqual(['A-B', 'A-C', 'A-E', 'A-F', 'B-C', 'B-F']);
    expect(n?.links.find((l) => [l.source, l.target].sort().join() === `${G}A.md,${G}B.md`)?.mutual).toBe(true);
    expect(n?.links.find((l) => l.source === `${G}C.md` && l.target === `${G}A.md`)?.mutual).toBe(false);
  });

  it('depth 2 reaches the neighbours of neighbours, through cycles without looping', () => {
    const n = neighbourhood(graph, `${G}A.md`, 2, 40);
    expect(titles(n)).toEqual(['A', 'B', 'C', 'E', 'F', 'D']);
    expect(n?.nodes.find((x) => x.title === 'D')?.distance).toBe(2);
    expect(pairs(n)).toContain('C-D');
  });

  it('keeps the closest and most linked notes under the cap and counts the others', () => {
    const n = neighbourhood(graph, `${G}A.md`, 2, 3);
    expect(titles(n)).toEqual(['A', 'B', 'C']);
    expect(n?.hidden).toBe(3);
    expect(pairs(n)).toEqual(['A-B', 'A-C', 'B-C']);
  });

  it('always keeps the centre', () => {
    expect(titles(neighbourhood(graph, `${G}A.md`, 1, 0))).toEqual(['A']);
  });

  it('an isolated note is alone on its board', () => {
    expect(neighbourhood(graph, `${G}Lone.md`, 2, 40)).toEqual({
      nodes: [{ path: `${G}Lone.md`, title: 'Lone', drawer: 'Graph', backlinks: 0, distance: 0 }],
      links: [],
      hidden: 0,
    });
  });

  it('an unknown note has no neighbourhood', () => {
    expect(neighbourhood(graph, `${G}Nowhere.md`, 1, 40)).toBeNull();
  });
});
