import type Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  backlinks,
  drawerStats,
  HIT_END,
  HIT_START,
  hubs,
  neighbourhood,
  noIncoming,
  orphans,
  outgoing,
  searchAnyWord,
  searchText,
} from './graph-queries';
import { indexVault } from '@/testing/temp-vault';

const K = 'Knowledge/';
let db: Database.Database;

beforeAll(async () => {
  ({ db } = await indexVault({
    [`${K}CQRS.md`]: 'Split reads from writes. [[Repository]] [[CQRS]]',
    [`${K}Repository.md`]: 'See [[CQRS]] and again [[CQRS]].',
    [`${K}DTO.md`]: 'Transfer object. [[CQRS]]',
    [`${K}Alone.md`]: 'Nobody links to me.',
    'Logs/hot.md': 'Café [[Ghost]]',
  }));
});

describe('links between notes and search', () => {
  it("a note's backlinks are the distinct notes linking to it, itself left out", () => {
    expect(backlinks(db, `${K}CQRS.md`).map((n) => n.title)).toEqual(['DTO', 'Repository']);
  });

  it("a note's outgoing links are the notes it reaches, itself left out", () => {
    expect(outgoing(db, `${K}CQRS.md`).map((n) => n.title)).toEqual(['Repository']);
  });

  it('the hubs are the notes most linked to, counted once per linking note', () => {
    expect(hubs(db, 2)).toEqual([
      { path: `${K}CQRS.md`, title: 'CQRS', drawer: 'Knowledge', count: 2 },
      { path: `${K}Repository.md`, title: 'Repository', drawer: 'Knowledge', count: 1 },
    ]);
  });

  it('an orphan has no incoming link and no link to an existing note', () => {
    expect(orphans(db).map((n) => n.title)).toEqual(['Alone', 'hot']);
  });

  it('unreferenced notes are those nobody links to', () => {
    expect(noIncoming(db).map((n) => n.title)).toEqual(['Alone', 'DTO', 'hot']);
  });

  it('each drawer counts its notes and their words', () => {
    expect(drawerStats(db)).toEqual([
      { drawer: 'Knowledge', notes: 4, words: 18 },
      { drawer: 'Logs', notes: 1, words: 2 },
    ]);
  });

  it('search ignores case and accents and matches prefixes', () => {
    const results = searchText(db, 'cafe', 5);
    expect(results.map((r) => r.title)).toEqual(['hot']);
    expect(results[0]?.snippet).toContain(`${HIT_START}Café${HIT_END}`);
  });

  it('search survives any user input', () => {
    for (const query of ['"', "c'est (un) test", 'AND OR NOT', '*', 'NEAR(a b)', '   ', 'a:b']) {
      expect(() => searchText(db, query, 5)).not.toThrow();
    }
  });
});

describe('what counts as a link', () => {
  let links: Database.Database;

  beforeAll(async () => {
    ({ db: links } = await indexVault({
      'Target.md': 'The note everyone points at.',
      'Embedding.md': 'Shown inline: ![[Target]]',
      'Heading.md': 'See [[Target#Section|the section]].',
      'Frontmatter.md': '---\nrelated: "[[Target]]"\nup: "[[Heading]]"\n---\nOnly metadata points elsewhere.',
    }));
  });

  it('an embed or a link to a heading counts as a backlink and for the hubs', () => {
    expect(backlinks(links, 'Target.md').map((n) => n.title)).toEqual(['Embedding', 'Heading']);
    expect(hubs(links, 1)).toMatchObject([{ title: 'Target', count: 2 }]);
  });

  it('links written in the frontmatter are not links', () => {
    expect(outgoing(links, 'Frontmatter.md')).toEqual([]);
    expect(backlinks(links, 'Heading.md')).toEqual([]);
    expect(orphans(links).map((n) => n.title)).toEqual(['Frontmatter']);
  });
});

describe('search ranking', () => {
  it('a note whose title matches ranks above notes that only mention the words', async () => {
    const { db: ranked } = await indexVault({
      'Mentions.md': 'Event sourcing, event sourcing and more event sourcing.',
      'Event sourcing.md': 'Storing what happened instead of the current state.',
    });
    expect(searchText(ranked, 'event sourcing', 5).map((r) => r.title)).toEqual(['Event sourcing', 'Mentions']);
    expect(searchAnyWord(ranked, 'anything on sourcing?', 5)).toEqual(['Event sourcing.md', 'Mentions.md']);
  });
});

describe('questions to the archive', () => {
  it('finds notes matching any word of a question, best match first', () => {
    expect(searchAnyWord(db, "qu'est-ce que j'ai noté sur transfer et writes ?", 5)).toEqual([
      `${K}DTO.md`,
      `${K}CQRS.md`,
    ]);
  });

  it('ignores words too short to mean anything and survives any input', () => {
    expect(searchAnyWord(db, 'a de "', 5)).toEqual([]);
    expect(() => searchAnyWord(db, 'NEAR(a b) AND OR * a:b', 5)).not.toThrow();
  });
});

describe('the neighbourhood of a note', () => {
  const G = 'Graph/';
  let graph: Database.Database;
  const titles = (n: { nodes: { title: string }[] } | null) => n?.nodes.map((x) => x.title);
  const pairs = (n: { links: { source: string; target: string }[] } | null) =>
    n?.links
      .map((l) =>
        [l.source, l.target]
          .map((p) => p.slice(G.length, -3))
          .sort()
          .join('-'),
      )
      .sort();

  beforeAll(async () => {
    ({ db: graph } = await indexVault({
      [`${G}A.md`]: '[[B]] [[E]] [[A]] [[B]]',
      [`${G}B.md`]: '[[C]] [[Ghost]] [[A]]',
      [`${G}C.md`]: '[[A]] [[D]]',
      [`${G}D.md`]: 'End of the line.',
      [`${G}E.md`]: 'Leaf.',
      [`${G}F.md`]: '[[A]] [[B]]',
      [`${G}Lone.md`]: 'Nothing here.',
    }));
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
