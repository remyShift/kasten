import { openDatabase, pluck, type Database } from '@/vault-index/sqlite';
import { describe, expect, it } from 'vitest';
import { applyHistorySchema, HISTORY_SCHEMA_VERSION, latestAnswers, readAnswer, saveAnswer } from './history';

const schemaVersion = (db: Database) => pluck(db.prepare('PRAGMA user_version')).get();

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

  it('carries the version of its schema, so a later version knows what to migrate (ADR 0030)', () => {
    expect(schemaVersion(history())).toBe(HISTORY_SCHEMA_VERSION);
  });

  it('leaves the version a later Kasten wrote, whose migrations would otherwise run again', () => {
    const db = openDatabase(':memory:');
    db.exec(`PRAGMA user_version = ${HISTORY_SCHEMA_VERSION + 1}`);
    applyHistorySchema(db);
    expect(schemaVersion(db)).toBe(HISTORY_SCHEMA_VERSION + 1);
  });

  it('keeps the answers of a history written before it carried a version', () => {
    const db = openDatabase(':memory:');
    db.exec(`CREATE TABLE answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT, question TEXT NOT NULL, answer TEXT NOT NULL,
      mode TEXT NOT NULL, sources TEXT NOT NULL, created_at INTEGER NOT NULL
    )`);
    db.prepare('INSERT INTO answers (question, answer, mode, sources, created_at) VALUES (?, ?, ?, ?, ?)').run(
      'older',
      'kept',
      'search',
      '[]',
      0,
    );
    applyHistorySchema(db);
    expect(latestAnswers(db).map((entry) => entry.question)).toEqual(['older']);
    expect(schemaVersion(db)).toBe(HISTORY_SCHEMA_VERSION);
  });

  it('keeps entries saved in the same millisecond in saving order', () => {
    const db = history();
    const at = new Date();
    saveAnswer(db, { question: 'first', answer: '', mode: 'search', sources: [] }, at);
    saveAnswer(db, { question: 'second', answer: '', mode: 'search', sources: [] }, at);
    expect(latestAnswers(db).map((e) => e.question)).toEqual(['second', 'first']);
  });
});
