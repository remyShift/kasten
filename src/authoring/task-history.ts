import { formatDate, ISO_DAY_FORMAT, ISO_NOTATION, startsWithDate } from '@/shared/dates';
import type { PropertyValue } from '@/vault-index/frontmatter';

interface EntryDate {
  at: Date;
  /** How the vault writes a day. */
  dateFormat: string | undefined;
  /** The entries already there. */
  history: PropertyValue[];
}

/** One history is not written in two formats: the vault's waits for a history that is not in `YYYY-MM-DD` (ADR 0053). */
export function historyEntry(status: string, { at, dateFormat, history }: EntryDate): string {
  const last = history.at(-1);
  const isIso = typeof last === 'string' && startsWithDate(last, ISO_NOTATION) !== null;
  return `${formatDate(at, isIso ? ISO_DAY_FORMAT : historyDateFormat(dateFormat))} ${status}`;
}

const SAMPLE_DAY = new Date('2026-12-15T00:00');

/** An entry is read as a day, a space, then a status: a day in letters or with a space would not tell where it ends. */
export function historyDateFormat(vaultFormat: string | undefined): string {
  if (vaultFormat === undefined) return ISO_DAY_FORMAT;
  return /[\p{L}\s]/u.test(formatDate(SAMPLE_DAY, vaultFormat)) ? ISO_DAY_FORMAT : vaultFormat;
}
