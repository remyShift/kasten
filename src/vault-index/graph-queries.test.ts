import Database from 'better-sqlite3';
import { beforeAll, describe, expect, it } from 'vitest';
import { toDrawers } from './drawers';
import { buildGraph } from './graph-builder';
import { applyGraphSchema, replaceGraph } from './graph-store';
import { backlinks, drawerStats, HIT_END, HIT_START, hubs, noIncoming, orphans, outgoing, searchAnyWord, searchText } from './graph-queries';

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
