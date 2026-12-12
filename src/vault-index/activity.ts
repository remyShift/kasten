import type Database from 'better-sqlite3';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { VaultSettings } from '@/settings/settings';

const DAY_MARKER = /^@\d{4}-\d{2}-\d{2}$/;

/**
 * Counts distinct markdown files touched per day in the output of
 * `git log --name-only --format=@%ad --date=short`. A file committed several times
 * on the same day (auto-commit plugins) counts once for that day.
 */
export function parseGitLog(output: string): Map<string, number> {
  const files = new Map<string, Set<string>>();
  let day: string | null = null;
  for (const line of output.split('\n')) {
    if (DAY_MARKER.test(line)) {
      day = line.slice(1);
      if (!files.has(day)) files.set(day, new Set());
    } else if (day && line.endsWith('.md')) {
      files.get(day)?.add(line);
    }
  }
  const days = new Map<string, number>();
  for (const [d, set] of files) if (set.size > 0) days.set(d, set.size);
  return days;
}

/** Fallback when the vault is not a git repository: one touch per file, on its last modification day. */
export function activityFromMtimes(mtimesMs: number[]): Map<string, number> {
  const days = new Map<string, number>();
  for (const ms of mtimesMs) {
    const d = new Date(ms);
    const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return days;
}

export function monthlyTotals(days: Map<string, number>): { month: string; files: number }[] {
  const months = new Map<string, number>();
  for (const [day, count] of days) {
    const month = day.slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + count);
  }
  return [...months].sort(([a], [b]) => a.localeCompare(b)).map(([month, files]) => ({ month, files }));
}

const run = promisify(execFile);

/** Past this, a page stops waiting for the history and counts modification times instead. */
const GIT_LOG_TIMEOUT_MS = 5_000;
const GIT_HEAD_TIMEOUT_MS = 2_000;

/** Read-only: `git log` never modifies anything. No git command that writes is allowed in this app. */
export async function readGitActivity(vaultDir: string, timeoutMs = GIT_LOG_TIMEOUT_MS): Promise<Map<string, number>> {
  const { stdout } = await run(
    'git',
    [
      '-C',
      vaultDir,
      '-c',
      'core.quotepath=false',
      'log',
      '--name-only',
      '--format=@%ad',
      '--date=short',
      '--no-renames',
      '--',
      '.',
    ],
    { maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs },
  );
  return parseGitLog(stdout);
}

/** The id of the vault's current commit: cheap, and it changes whenever the history does. Read-only. */
export async function readGitHead(vaultDir: string): Promise<string> {
  const { stdout } = await run('git', ['-C', vaultDir, 'rev-parse', 'HEAD'], { timeout: GIT_HEAD_TIMEOUT_MS });
  return stdout.trim();
}

export interface GitReaders {
  head: (vaultDir: string) => Promise<string>;
  log: (vaultDir: string) => Promise<Map<string, number>>;
}

const SYSTEM_GIT: GitReaders = { head: readGitHead, log: (dir) => readGitActivity(dir) };

// A vault with auto-commits can hold tens of thousands of commits: read the history once per commit, not per page.
// The read itself is kept, not only its result: pages asked together share it, and a history too slow to read
// is not tried again (pages count modification times) until the vault gets a new commit.
const CACHE_KEY = Symbol.for('kasten.git-activity');
const holder = globalThis as typeof globalThis & {
  [CACHE_KEY]?: Map<string, { head: string; days: Promise<Map<string, number> | null> }>;
};
const cache = (holder[CACHE_KEY] ??= new Map());

async function cachedGitActivity(vaultDir: string, git: GitReaders): Promise<Map<string, number> | null> {
  const head = await git.head(vaultDir);
  const hit = cache.get(vaultDir);
  if (hit?.head === head) return hit.days;
  const days = git.log(vaultDir).catch(() => null);
  cache.set(vaultDir, { head, days });
  return days;
}

/** The vault's activity from its git history when it has one (or the settings say so), else from the index's modification times. */
export async function readVaultActivity(
  db: Database.Database,
  settings: VaultSettings,
  git: GitReaders = SYSTEM_GIT,
): Promise<Map<string, number>> {
  const useGit =
    settings.activity === 'git' || (settings.activity === 'auto' && existsSync(join(settings.vaultDir, '.git')));
  if (useGit) {
    try {
      const days = await cachedGitActivity(settings.vaultDir, git);
      if (days) return days;
    } catch {
      // Not a usable git repository after all, or its history is too slow to read: fall back to modification times.
    }
  }
  return activityFromMtimes(db.prepare('SELECT mtime_ms FROM notes').pluck().all() as number[]);
}
