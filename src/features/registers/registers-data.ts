import type Database from 'better-sqlite3';
import picomatch from 'picomatch';
import { drawerColor } from '@/shared/ui/drawer-colors';
import { monthlyTotals } from '@/vault-index/activity';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findDailyNotes } from '@/vault-index/daily';
import type { Drawer } from '@/vault-index/drawers';
import { drawerStats, hubs, noIncoming, orphans, type NoteRef } from '@/vault-index/graph-queries';
import type { VaultSettings } from '@/settings/settings';

export interface RegistersOptions {
  drawers: Drawer[];
  /** The vault's non-markdown files, as the index found them. */
  attachments: string[];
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
 * and links to notes the settings exclude (templates) are not notes to write.
 */
function unresolvedTargets(db: Database.Database, settings: VaultSettings, attachments: string[], limit: number) {
  const toAttachment = createLinkResolver(attachments);
  const isExcluded = settings.exclude.length > 0 ? picomatch(settings.exclude, { dot: true, nocase: true }) : () => false;
  const asked = (target: string) => {
    const name = target.normalize('NFC').trim();
    return !ATTACHMENT.test(name) && !toAttachment(name) && !isExcluded(/\.md$/i.test(name) ? name : `${name}.md`);
  };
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

/** Everything the registers show, from the index only. */
export function getRegistersData(db: Database.Database, settings: VaultSettings, { drawers, attachments, activity, today, listLimit = LIST_LIMIT }: RegistersOptions) {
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
    unresolved: unresolvedTargets(db, settings, attachments, UNRESOLVED),
    dailies: dailiesPerMonth(paths, settings, today),
  };
}

export type RegistersData = ReturnType<typeof getRegistersData>;
