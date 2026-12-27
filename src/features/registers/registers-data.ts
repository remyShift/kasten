import { pluck, type Database, selectAll, selectOne } from '@/vault-index/sqlite';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findDailyNotes } from '@/vault-index/daily';
import type { Drawer } from '@/vault-index/drawers';
import { drawerStats, hubs, noIncoming, orphans, type NoteRef } from '@/vault-index/graph-queries';
import type { VaultSettings } from '@/settings/settings';
import { activityCalendar } from './activity-calendar';

export interface RegistersOptions {
  drawers: Drawer[];
  attachments: string[];
  excludedNotes: string[];
  activity: Map<string, number>;
  today: Date;
  listLimit?: number;
}

const HUBS = 10;
const UNRESOLVED = 15;
const LIST_LIMIT = 40;

const capped = (notes: NoteRef[], limit: number) => ({ total: notes.length, notes: notes.slice(0, limit) });

const ATTACHMENT =
  /\.(png|jpe?g|gif|bmp|svg|webp|avif|mp3|wav|m4a|ogg|3gp|flac|webm|mp4|ogv|mov|mkv|pdf|canvas|base)$/i;

function unresolvedTargets(db: Database, existing: string[], limit: number) {
  const toExistingFile = createLinkResolver(existing);
  const asked = (target: string) => !ATTACHMENT.test(target.trim()) && !toExistingFile(target);
  const rows = selectAll<{ target: string; count: number }>(
    db.prepare(
      `SELECT MIN(target) AS target, COUNT(DISTINCT src) AS count FROM links
       WHERE target_path IS NULL AND embed = 0 GROUP BY target COLLATE NOCASE
       ORDER BY count DESC, target COLLATE NOCASE`,
    ),
  );
  return rows.filter((row) => asked(row.target)).slice(0, limit);
}

function dailiesPerMonth(
  paths: string[],
  settings: VaultSettings,
  today: Date,
): { month: string; notes: number }[] | null {
  if (!settings.daily) return null;
  const months = new Map<string, number>();
  for (const { date } of findDailyNotes(paths, settings.daily, today)) {
    const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, notes]) => ({ month, notes }));
}

const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const isoDay = (d: Date) => `${monthOf(d)}-${String(d.getDate()).padStart(2, '0')}`;

function records(activity: Map<string, number>, today: Date) {
  const days = [...activity].filter(([day, n]) => n > 0 && day <= isoDay(today));
  if (days.length === 0) return { busiestMonth: null, quietestMonth: null, busiestDay: null };

  const byMonth = new Map<string, number>();
  for (const [day, n] of days) byMonth.set(day.slice(0, 7), (byMonth.get(day.slice(0, 7)) ?? 0) + n);
  const first = [...byMonth.keys()].sort()[0] ?? monthOf(today);
  const all: { month: string; files: number }[] = [];
  for (
    let d = new Date(Number(first.slice(0, 4)), Number(first.slice(5, 7)) - 1, 1);
    d <= today;
    d = new Date(d.getFullYear(), d.getMonth() + 1, 1)
  ) {
    all.push({ month: monthOf(d), files: byMonth.get(monthOf(d)) ?? 0 });
  }
  const busiestMonth = all.reduce((best, m) => (m.files > best.files ? m : best));
  const finished = all.filter((m) => m.month !== monthOf(today));
  const quietest = finished.length === 0 ? null : finished.reduce((best, m) => (m.files < best.files ? m : best));
  const [date, count] = days.reduce((best, d) => (d[1] > best[1] || (d[1] === best[1] && d[0] < best[0]) ? d : best));
  return {
    busiestMonth,
    quietestMonth: quietest && quietest.month !== busiestMonth.month ? quietest : null,
    busiestDay: { date, count },
  };
}

function mostCited(db: Database, drawers: Drawer[]) {
  const ids = drawers.map((drawer) => drawer.id);
  return hubs(db, HUBS).map((hub) => ({
    ...hub,
    key: drawers.find((drawer) => drawer.id === hub.drawer)?.key ?? '',
    color: drawerColor(ids, hub.drawer),
  }));
}

export function getRegistersData(
  db: Database,
  settings: VaultSettings,
  { drawers, attachments, excludedNotes, activity, today, listLimit = LIST_LIMIT }: RegistersOptions,
) {
  const stats = new Map(drawerStats(db).map((s) => [s.drawer, s]));
  const ids = drawers.map((d) => d.id);
  const paths = pluck(db.prepare('SELECT path FROM notes')).all() as string[];
  const totals = selectOne<{
    notes: number;
    words: number;
  }>(db.prepare('SELECT COUNT(*) AS notes, COALESCE(SUM(words), 0) AS words FROM notes')) ?? { notes: 0, words: 0 };
  const links = pluck(
    db.prepare(
      'SELECT COUNT(DISTINCT src || char(0) || target_path) FROM links WHERE target_path IS NOT NULL AND target_path <> src',
    ),
  ).get() as number;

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
    hubs: mostCited(db, drawers),
    orphans: capped(orphans(db), listLimit),
    unreferenced: capped(noIncoming(db), listLimit),
    unresolved: unresolvedTargets(db, [...attachments, ...excludedNotes], UNRESOLVED),
    dailies: dailiesPerMonth(paths, settings, today),
    calendar: activityCalendar(activity, today),
    records: records(activity, today),
    captured: settings.captureFolder
      ? (pluck(db.prepare('SELECT COUNT(*) FROM notes WHERE folder = ?')).get(settings.captureFolder) as number)
      : null,
  };
}

export type RegistersData = ReturnType<typeof getRegistersData>;
