import type Database from 'better-sqlite3';
import { monthlyTotals } from '@/vault-index/activity';
import { dailyNotePath, findDailyNotes, findTodaysDaily, hasDailyNamedNote } from '@/vault-index/daily';
import { parseLeadingDate } from '@/shared/dates';
import type { Drawer } from '@/vault-index/drawers';
import { drawerStats, hubs, orphans, type NoteRef } from '@/vault-index/graph-queries';
import type { VaultSettings } from '@/settings/settings';

export interface DeskOptions {
  today: Date;
  activity: Map<string, number>;
  drawers: Drawer[];
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

/** Everything the desk (home page) shows, computed from the index. Nothing here knows how the vault is organised. */
export function getDeskData(db: Database.Database, settings: VaultSettings, { today, activity, drawers }: DeskOptions) {
  const count = (sql: string, ...params: unknown[]) => db.prepare(sql).pluck().get(...params) as number;
  const paths = db.prepare('SELECT path FROM notes').pluck().all() as string[];
  const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const sixMonthsAgo = new Date(today.getFullYear(), today.getMonth() - 6, today.getDate());

  let daily = null;
  let onThisDay: NoteRef | null = null;
  if (settings.daily) {
    const dailies = findDailyNotes(paths, settings.daily, today);
    const configured = dailyNotePath(today, settings.daily);
    // Today's daily as the search recognises it (folder names may be in another language), else at the configured path.
    const found = findTodaysDaily(paths, settings.daily, today) ?? paths.find((p) => p.toLowerCase() === configured.toLowerCase()) ?? null;
    const path = found ?? configured;
    const exists = found !== null;
    // Newest first: skip dailies written ahead, the last one is the newest up to today.
    const last = dailies.find((d) => d.date <= today) ?? null;
    daily = { path, exists, last, started: exists || last !== null || hasDailyNamedNote(paths, settings.daily, today) };
    const past = dailies.find((d) => sameDay(d.date, sixMonthsAgo));
    if (past) onThisDay = db.prepare('SELECT path, title, drawer FROM notes WHERE path = ?').get(past.path) as NoteRef;
  }

  const shelves = settings.shelves.map((shelf) => ({
    label: shelf.label,
    items: (db.prepare('SELECT path, title FROM notes WHERE folder = ? ORDER BY title').all(shelf.folder) as { path: string; title: string }[]).map(
      (note) => {
        const due = shelf.dateFormat ? parseLeadingDate(note.title, shelf.dateFormat, settings.locale) : null;
        return { ...note, overdue: due !== null && due.getTime() < startOfToday.getTime() };
      },
    ),
  }));

  const stats = new Map(drawerStats(db).map((s) => [s.drawer, s]));

  return {
    owner: settings.owner,
    totals: {
      notes: count('SELECT COUNT(*) FROM notes'),
      links: count('SELECT COUNT(DISTINCT src || char(0) || target_path) FROM links WHERE target_path IS NOT NULL AND target_path <> src'),
      orphans: orphans(db).length,
      capture: settings.captureFolder ? count('SELECT COUNT(*) FROM notes WHERE folder = ?', settings.captureFolder) : null,
    },
    drawers: drawers.map((d) => ({ ...d, notes: stats.get(d.id)?.notes ?? 0, words: stats.get(d.id)?.words ?? 0 })),
    hubs: hubs(db, 5),
    daily,
    onThisDay,
    shelves,
    months: monthlyTotals(activity),
    recent: db.prepare('SELECT path, title, drawer FROM notes ORDER BY mtime_ms DESC LIMIT 4').all() as NoteRef[],
  };
}

export type DeskData = ReturnType<typeof getDeskData>;
