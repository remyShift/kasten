import { openDatabase } from '@/vault-index/sqlite';
import { describe, expect, it } from 'vitest';
import { applyHistorySchema, latestAnswers, readAnswer, saveAnswer } from './history';

function history() {
  const db = openDatabase(':memory:');
  applyHistorySchema(db);
  return db;
}

describe('archivist history', () => {
  it('returns null for an unknown entry', () => {
    expect(readAnswer(history(), 42)).toBeNull();
  });

  it('lists the 50 latest questions, newest first', () => {
    const db = history();
    for (let i = 0; i < 55; i++)
      saveAnswer(db, { question: `q${i}`, answer: '', mode: 'search', sources: [] }, new Date(2026, 0, 1, 0, i));
    const latest = latestAnswers(db);
    expect(latest).toHaveLength(50);
    expect(latest[0]).toMatchObject({ question: 'q54', mode: 'search' });
    expect(latest[0]?.createdAt).toEqual(new Date(2026, 0, 1, 0, 54));
    expect(latest.at(-1)?.question).toBe('q5');
  });

  it('keeps entries saved in the same millisecond in saving order', () => {
    const db = history();
    const at = new Date();
    saveAnswer(db, { question: 'first', answer: '', mode: 'search', sources: [] }, at);
    saveAnswer(db, { question: 'second', answer: '', mode: 'search', sources: [] }, at);
    expect(latestAnswers(db).map((e) => e.question)).toEqual(['second', 'first']);
  });
});
