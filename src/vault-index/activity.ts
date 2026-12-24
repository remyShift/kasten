import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { VaultSettings } from '@/settings/settings';
import { activityByFileDate, creationsByFileDate } from './day-counts';
import { gitDays, type DayCount, type GitReaders } from './git-history';
import type { Database } from './sqlite';

/** Without a usable history, each count falls back to the dates the index keeps for every file. */
const COUNT_BY_FILE_DATE: Record<DayCount, (db: Database) => Map<string, number>> = {
  activity: activityByFileDate,
  creations: creationsByFileDate,
};

export function readVaultActivity(
  db: Database,
  settings: VaultSettings,
  git?: GitReaders,
): Promise<Map<string, number>> {
  return readVaultDays(db, settings, { count: 'activity', git });
}

export function readVaultCreations(
  db: Database,
  settings: VaultSettings,
  git?: GitReaders,
): Promise<Map<string, number>> {
  return readVaultDays(db, settings, { count: 'creations', git });
}

async function readVaultDays(
  db: Database,
  settings: VaultSettings,
  { count, git }: { count: DayCount; git: GitReaders | undefined },
): Promise<Map<string, number>> {
  const useGit =
    settings.activity === 'git' || (settings.activity === 'auto' && existsSync(join(settings.vaultDir, '.git')));
  if (useGit) {
    try {
      const days = await gitDays(settings.vaultDir, count, git);
      if (days) return days;
    } catch {
      // Not a usable git repository after all: fall back to the index's times.
    }
  }
  return COUNT_BY_FILE_DATE[count](db);
}
