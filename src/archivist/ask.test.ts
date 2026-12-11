import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { ask, type ArchivistEvent } from './ask';
import type { Answerer } from './answerer';
import type { ArchivistContext } from './context';
import { applyHistorySchema, readAnswer } from './history';

const notes = [
  { path: 'Knowledge/CQRS.md', title: 'CQRS', excerpt: 'Split reads from writes.' },
  { path: 'Knowledge/Repository.md', title: 'Repository', excerpt: 'Access to aggregates.' },
];
const context = async (question: string): Promise<ArchivistContext> => ({ question, notes });
const resolveNote = (target: string) => ({ cqrs: 'Knowledge/CQRS.md', dto: 'Other/DTO.md' })[target.toLowerCase()] ?? null;
const answering = (...chunks: string[]): Answerer => ({
  async *answer() {
    yield* chunks;
  },
});

function history() {
  const db = new Database(':memory:');
  applyHistorySchema(db);
  return db;
}

async function run(answerer: Answerer | null, db = history(), signal = new AbortController().signal) {
  const events: ArchivistEvent[] = [];
  for await (const event of ask('What is CQRS?', 'claude', { context, answerer, history: db, resolveNote }, signal)) events.push(event);
  return { events, db };
}

describe('ask', () => {
  it('sends the consulted notes, then the answer as it comes, then the cited sources and the saved entry', async () => {
    const { events, db } = await run(answering('It splits ', 'reads ([[CQRS]], [[DTO]], [[Nowhere]]).'));
    expect(events.map((e) => e.type)).toEqual(['sources', 'text', 'text', 'done']);
    expect(events[0]).toMatchObject({ sources: [{ path: 'Knowledge/CQRS.md', cited: false }, { path: 'Knowledge/Repository.md', cited: false }] });
    const done = events[3] as Extract<ArchivistEvent, { type: 'done' }>;
    expect(done.sources.map((s) => [s.path, s.cited])).toEqual([
      ['Knowledge/CQRS.md', true],
      ['Knowledge/Repository.md', false],
    ]);
    expect(done.links).toEqual({ cqrs: 'Knowledge/CQRS.md', dto: 'Other/DTO.md' });
    expect(readAnswer(db, done.historyId)).toMatchObject({ question: 'What is CQRS?', answer: 'It splits reads ([[CQRS]], [[DTO]], [[Nowhere]]).', mode: 'claude' });
  });

  it('only lists the notes found when there is no model', async () => {
    const { events, db } = await run(null);
    expect(events.map((e) => e.type)).toEqual(['sources', 'done']);
    const done = events[1] as Extract<ArchivistEvent, { type: 'done' }>;
    expect(readAnswer(db, done.historyId)?.sources).toHaveLength(2);
  });

  it('reports a failing model and saves nothing', async () => {
    const failing: Answerer = {
      async *answer() {
        yield 'half';
        throw new Error('claude failed: refused');
      },
    };
    const { events, db } = await run(failing);
    expect(events.at(-1)).toEqual({ type: 'error', message: 'claude failed: refused' });
    expect(db.prepare('SELECT COUNT(*) FROM answers').pluck().get()).toBe(0);
  });

  it('stops quietly and saves nothing when the question is abandoned', async () => {
    const controller = new AbortController();
    const slow: Answerer = {
      async *answer(_context, signal) {
        yield 'first';
        controller.abort();
        signal.throwIfAborted();
        yield 'never';
      },
    };
    const { events, db } = await run(slow, history(), controller.signal);
    expect(events.map((e) => e.type)).toEqual(['sources', 'text']);
    expect(db.prepare('SELECT COUNT(*) FROM answers').pluck().get()).toBe(0);
  });
});
