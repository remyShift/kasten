import type Database from 'better-sqlite3';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { monthlyTotals } from '@/vault-index/activity';
import { findDailyNotes } from '@/vault-index/daily';
import type { Drawer } from '@/vault-index/drawers';
import { drawerStats, hubs, noIncoming, orphans, type NoteRef } from '@/vault-index/graph-queries';
import type { VaultSettings } from '@/settings/settings';

export interface RegistersOptions {
  drawers: Drawer[];
  activity: Map<string, number>;
  today: Date;
  /** Most notes listed per register; the total is always given. */
  listLimit?: number;
}

const HUBS = 10;
const UNRESOLVED = 15;
const LIST_LIMIT = 40;

const capped = (notes: NoteRef[], limit: number) => ({ total: notes.length, notes: notes.slice(0, limit) });

/** Missing notes most linked to: the notes the vault keeps asking for. Embeds are attachments, not notes. */
function unresolvedTargets(db: Database.Database, limit: number): { target: string; count: number }[] {
  return db
    .prepare(
      `SELECT MIN(target) AS target, COUNT(DISTINCT src) AS count FROM links
       WHERE target_path IS NULL AND embed = 0 GROUP BY target COLLATE NOCASE
       ORDER BY count DESC, target COLLATE NOCASE LIMIT ?`,
    )
    .all(limit) as { target: string; count: number }[];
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

/** Everything the registers show, from the index only. */
export function getRegistersData(db: Database.Database, settings: VaultSettings, { drawers, activity, today, listLimit = LIST_LIMIT }: RegistersOptions) {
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
    unresolved: unresolvedTargets(db, UNRESOLVED),
    dailies: dailiesPerMonth(paths, settings, today),
  };
}

export type RegistersData = ReturnType<typeof getRegistersData>;
