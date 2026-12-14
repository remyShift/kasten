import { openDatabase, pluck, type Database, selectAll, selectOne } from '@/vault-index/sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from '@/settings/settings';
import type { Source } from './sources';

export interface NewAnswer {
  question: string;
  answer: string;
  mode: string;
  sources: Source[];
}

export interface HistoryEntry extends NewAnswer {
  id: number;
  createdAt: Date;
}

export type HistorySummary = Pick<HistoryEntry, 'id' | 'question' | 'mode' | 'createdAt'>;

export const HISTORY_LIMIT = 50;

/**
 * Raised with every change to the history's tables, which a later version migrates from (ADR 0030): unlike the
 * index, the history cannot be rebuilt from the vault. A history written before this number had the version 1 tables.
 */
export const HISTORY_SCHEMA_VERSION = 1;

export function applyHistorySchema(db: Database): void {
  db.exec('PRAGMA journal_mode = WAL');
  db.exec(`
    CREATE TABLE IF NOT EXISTS answers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      question TEXT NOT NULL,
      answer TEXT NOT NULL,
      mode TEXT NOT NULL,
      sources TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_answers_created ON answers(created_at);
  `);
  // Only a history that carries no version yet is stamped: lowering a later version's number would run its
  // migrations again on its next start.
  if (pluck(db.prepare('PRAGMA user_version')).get() === 0) db.exec(`PRAGMA user_version = ${HISTORY_SCHEMA_VERSION}`);
}

export function saveAnswer(db: Database, entry: NewAnswer, now = new Date()): number {
  const result = db
    .prepare('INSERT INTO answers (question, answer, mode, sources, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(entry.question, entry.answer, entry.mode, JSON.stringify(entry.sources), now.getTime());
  return Number(result.lastInsertRowid);
}

export function latestAnswers(db: Database, limit = HISTORY_LIMIT): HistorySummary[] {
  const rows = selectAll<{ id: number; question: string; mode: string; created_at: number }>(
    db.prepare('SELECT id, question, mode, created_at FROM answers ORDER BY created_at DESC, id DESC LIMIT ?'),
    limit,
  );
  return rows.map((r) => ({ id: r.id, question: r.question, mode: r.mode, createdAt: new Date(r.created_at) }));
}

export function readAnswer(db: Database, id: number): HistoryEntry | null {
  const row = selectOne<{
    id: number;
    question: string;
    answer: string;
    mode: string;
    sources: string;
    created_at: number;
  }>(db.prepare('SELECT * FROM answers WHERE id = ?'), id);
  if (!row) return null;
  return {
    id: row.id,
    question: row.question,
    answer: row.answer,
    mode: row.mode,
    sources: JSON.parse(row.sources) as Source[],
    createdAt: new Date(row.created_at),
  };
}

// One connection for the whole process (Next bundles routes separately, hence globalThis).
const HISTORY_KEY = Symbol.for('kasten.archivist-history');
const holder = globalThis as typeof globalThis & { [HISTORY_KEY]?: Database };

/** The history lives in the data dir, not the cache: unlike the index, it cannot be rebuilt from the vault. */
export function openHistory(): Database {
  if (!holder[HISTORY_KEY]) {
    mkdirSync(dataDir(), { recursive: true });
    const db = openDatabase(join(dataDir(), 'archivist.db'));
    applyHistorySchema(db);
    holder[HISTORY_KEY] = db;
  }
  return holder[HISTORY_KEY];
}
