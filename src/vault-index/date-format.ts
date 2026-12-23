import type { VaultSettings } from '@/settings/settings';
import { isDateIn, isDayFormat, ISO_DAY_FORMAT, type DateNotation } from '@/shared/dates';
import { selectAll, type Database } from './sqlite';

/** The date format the notes show (ADR 0048). */
export interface DeducedDateFormat {
  format: string;
  /** False when no note holds a date: the format is then only a default. */
  found: boolean;
}

/** Formats told apart in the notes; of two that are level, the first wins: the day before the month, then a leading zero. */
const COMMON_FORMATS = [
  ISO_DAY_FORMAT,
  ...['DD-MM-YYYY', 'DD/MM/YYYY', 'DD.MM.YYYY'],
  ...['MM-DD-YYYY', 'MM/DD/YYYY', 'MM.DD.YYYY'],
  ...['YYYY/MM/DD', 'YYYY.MM.DD'],
  ...['D-M-YYYY', 'D/M/YYYY', 'D.M.YYYY'],
  ...['M-D-YYYY', 'M/D/YYYY', 'M.D.YYYY'],
];

/** The config's format when it names one, else the one deduced. */
export function vaultDatesOf(
  settings: Pick<VaultSettings, 'dateFormat' | 'locale'>,
  deduced: DeducedDateFormat,
): DateNotation {
  return { format: settings.dateFormat ?? deduced.format, locale: settings.locale };
}

/**
 * The format of Obsidian's templates when notes hold dates written in it, else the one most dates are
 * written in. Not the most frequent one first: a program that fills notes can write more dates than
 * the user does, in a format of its own.
 */
export function deduceDateFormat(
  db: Database,
  settings: Pick<VaultSettings, 'templatesDateFormat' | 'locale'>,
): DeducedDateFormat {
  const obsidian = obsidianFormat(settings);
  const candidates = [...new Set([...(obsidian ? [obsidian] : []), ...COMMON_FORMATS])];
  const votes = votesFor(candidates, datesIn(db, candidates, settings.locale));
  if (obsidian && votesOf(votes, obsidian) > 0) return { format: obsidian, found: true };
  const best = mostVoted(candidates, votes);
  return votesOf(votes, best) > 0
    ? { format: best, found: true }
    : { format: obsidian ?? ISO_DAY_FORMAT, found: false };
}

function obsidianFormat({ templatesDateFormat }: Pick<VaultSettings, 'templatesDateFormat'>): string | null {
  return templatesDateFormat && isDayFormat(templatesDateFormat) ? templatesDateFormat : null;
}

/** A text the notes hold as a property, and every candidate it is a date in. */
interface DateText {
  notes: number;
  formats: string[];
}

function datesIn(db: Database, candidates: string[], locale: string): DateText[] {
  return textsWithDigits(db)
    .map(({ text, notes }) => ({
      notes,
      formats: candidates.filter((format) => isDateIn(text, { format, locale })),
    }))
    .filter(({ formats }) => formats.length > 0);
}

/** Text properties only: a list, such as a task's `history`, holds no date of its own. */
function textsWithDigits(db: Database): { text: string; notes: number }[] {
  return selectAll(
    db.prepare(
      `SELECT property.value AS text, count(*) AS notes FROM notes, json_each(notes.properties) AS property
       WHERE property.type = 'text' AND property.value GLOB '*[0-9]*' GROUP BY property.value`,
    ),
  );
}

type Votes = Map<string, number>;

const votesOf = (votes: Votes, format: string) => votes.get(format) ?? 0;

/**
 * `03-04-2026` is a date with the day first and with the month first: it counts for the one of the two
 * that the dates fitting only one, such as `15-12-2026`, show more often.
 */
function votesFor(candidates: string[], dates: DateText[]): Votes {
  const isUndecided = ({ formats }: DateText) => formats.some((format) => formats.includes(dayAndMonthSwapped(format)));
  const decided = tally(dates.filter((date) => !isUndecided(date)));
  const settled = dates.filter(isUndecided).map(({ notes, formats }) => ({
    notes,
    formats: formats.filter((format) => {
      const pair = candidates.filter((candidate) => candidate === format || candidate === dayAndMonthSwapped(format));
      return mostVoted(pair, decided) === format;
    }),
  }));
  return tally(settled, decided);
}

const dayAndMonthSwapped = (format: string) => format.replace(/[DM]/g, (token) => (token === 'D' ? 'M' : 'D'));

function tally(dates: DateText[], from: Votes = new Map()): Votes {
  const votes = new Map(from);
  for (const { notes, formats } of dates)
    for (const format of formats) votes.set(format, votesOf(votes, format) + notes);
  return votes;
}

/** The first of those level. */
function mostVoted(formats: string[], votes: Votes): string {
  return formats.reduce((best, format) => (votesOf(votes, format) > votesOf(votes, best) ? format : best));
}
