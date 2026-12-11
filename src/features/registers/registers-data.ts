import type Database from 'better-sqlite3';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { monthlyTotals } from '@/vault-index/activity';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findDailyNotes } from '@/vault-index/daily';
import type { Drawer } from '@/vault-index/drawers';
import { drawerStats, hubs, noIncoming, orphans, type NoteRef } from '@/vault-index/graph-queries';
import type { VaultSettings } from '@/settings/settings';
import { activityCalendar } from './activity-calendar';

export interface RegistersOptions {
  drawers: Drawer[];
  /** The vault's non-markdown files, as the index found them. */
  attachments: string[];
  /** The notes the settings exclude, as the index found them. */
  excludedNotes: string[];
  activity: Map<string, number>;
  today: Date;
  /** Most notes listed per register; the total is always given. */
  listLimit?: number;
}

const HUBS = 10;
const UNRESOLVED = 15;
const LIST_LIMIT = 40;

const capped = (notes: NoteRef[], limit: number) => ({ total: notes.length, notes: notes.slice(0, limit) });

// File types Obsidian opens itself rather than as notes: a link to one asks for a file, not for a note.
const ATTACHMENT = /\.(png|jpe?g|gif|bmp|svg|webp|avif|mp3|wav|m4a|ogg|3gp|flac|webm|mp4|ogv|mov|mkv|pdf|canvas|base)$/i;

/**
 * Missing notes most linked to: the notes the vault keeps asking for. Embeds, links to attachments
 * and links to files the index leaves out (templates) are not notes to write.
 */
function unresolvedTargets(db: Database.Database, existing: string[], limit: number) {
  const toExistingFile = createLinkResolver(existing);
  const asked = (target: string) => !ATTACHMENT.test(target.trim()) && !toExistingFile(target);
  const rows = db
    .prepare(
      `SELECT MIN(target) AS target, COUNT(DISTINCT src) AS count FROM links
       WHERE target_path IS NULL AND embed = 0 GROUP BY target COLLATE NOCASE
       ORDER BY count DESC, target COLLATE NOCASE`,
    )
    .all() as { target: string; count: number }[];
  return rows.filter((row) => asked(row.target)).slice(0, limit);
}

function dailiesPerMonth(paths: string[], settings: VaultSettings, today: Date): { month: string; notes: number }[] | null {
  if (!settings.daily) return null;
  const months = new Map<string, number>();
  for (const { date } of findDailyNotes(paths, settings.daily, today)) {
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, notes]) => ({ month, notes }));
}

/** Busiest and quietest calendar months from the first active month to this month, silent months counted as zero. */
function monthRecords(months: { month: string; files: number }[], today: Date) {
  const first = months.find((m) => m.files > 0);
  if (!first) return { busiestMonth: null, quietestMonth: null };
  const byMonth = new Map(months.map((m) => [m.month, m.files]));
  const all: { month: string; files: number }[] = [];
  for (let d = new Date(Number(first.month.slice(0, 4)), Number(first.month.slice(5, 7)) - 1, 1); d <= today; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    all.push({ month, files: byMonth.get(month) ?? 0 });
  }
  const pick = (better: (a: number, b: number) => boolean) => all.reduce((best, m) => (better(m.files, best.files) ? m : best));
  return { busiestMonth: pick((a, b) => a > b), quietestMonth: pick((a, b) => a < b) };
}

/** Everything the registers show, from the index only. */
export function getRegistersData(db: Database.Database, settings: VaultSettings, { drawers, attachments, excludedNotes, activity, today, listLimit = LIST_LIMIT }: RegistersOptions) {
  const stats = new Map(drawerStats(db).map((s) => [s.drawer, s]));
  const ids = drawers.map((d) => d.id);
  const paths = db.prepare('SELECT path FROM notes').pluck().all() as string[];
  const totals = db.prepare('SELECT COUNT(*) AS notes, COALESCE(SUM(words), 0) AS words FROM notes').get() as { notes: number; words: number };
  const links = db
    .prepare('SELECT COUNT(DISTINCT src || char(0) || target_path) FROM links WHERE target_path IS NOT NULL AND target_path <> src')
    .pluck()
    .get() as number;

  return {
    totals: { ...totals, links },
    drawers: drawers.map((d) => ({
      label: d.label,
      key: d.key,
      folder: d.folder,
      color: drawerColor(ids, d.id),
      notes: stats.get(d.id)?.notes ?? 0,
      words: stats.get(d.id)?.words ?? 0,
    })),
    outsideDrawers: stats.get(null) ?? null,
    months: monthlyTotals(activity),
    hubs: hubs(db, HUBS),
    orphans: capped(orphans(db), listLimit),
    unreferenced: capped(noIncoming(db), listLimit),
    unresolved: unresolvedTargets(db, [...attachments, ...excludedNotes], UNRESOLVED),
    dailies: dailiesPerMonth(paths, settings, today),
    calendar: activityCalendar(activity, today),
    records: monthRecords(monthlyTotals(activity), today),
    captured: settings.captureFolder
      ? (db.prepare('SELECT COUNT(*) FROM notes WHERE folder = ?').pluck().get(settings.captureFolder) as number)
      : null,
  };
}

export type RegistersData = ReturnType<typeof getRegistersData>;
