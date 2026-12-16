import { DatabaseSync, type SQLInputValue, type SQLOutputValue, type StatementSync } from 'node:sqlite';

/**
 * Node's own SQLite (ADR 0028). Node 26.11 renamed `DatabaseSync` to `Database` and kept the old name as an alias;
 * the old name stays until `@types/node` knows the new one.
 */
export type Database = DatabaseSync;

type Parameters = [named?: Record<string, SQLInputValue> | SQLInputValue, ...anonymous: SQLInputValue[]];

export function openDatabase(path: string): Database {
  return new DatabaseSync(path);
}

/** SQLite does not type a row; the query names its columns, so its caller names their shape. */
export function selectAll<Row>(statement: StatementSync, ...parameters: Parameters): Row[] {
  return statement.all(...bound(parameters)) as unknown as Row[];
}

export function selectOne<Row>(statement: StatementSync, ...parameters: Parameters): Row | undefined {
  return statement.get(...bound(parameters)) as unknown as Row | undefined;
}

/** The first column of each row, for queries that select one value. */
export function pluck(statement: StatementSync) {
  statement.setReturnArrays(true);
  return {
    get: (...parameters: Parameters): SQLOutputValue | undefined => firstOf(statement.get(...bound(parameters))),
    all: (...parameters: Parameters): SQLOutputValue[] =>
      statement.all(...bound(parameters)).map((row) => firstOf(row) ?? null),
  };
}

/** Readers see all of `work` or none of it; an error rolls it back and is passed on. */
export function inTransaction<Result>(db: Database, work: () => Result): Result {
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

// `setReturnArrays` makes each row an array, which the statement's types do not follow.
function firstOf(row: Record<string, SQLOutputValue> | undefined): SQLOutputValue | undefined {
  return (row as SQLOutputValue[] | undefined)?.[0];
}

function bound(parameters: Parameters): SQLInputValue[] {
  return parameters as SQLInputValue[];
}
