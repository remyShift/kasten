import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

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

/** Read-only: `git log` never modifies anything. No other git command is allowed in this app. */
export async function readGitActivity(vaultDir: string): Promise<Map<string, number>> {
  const { stdout } = await run(
    'git',
    ['-C', vaultDir, '-c', 'core.quotepath=false', 'log', '--name-only', '--format=@%ad', '--date=short', '--no-renames', '--', '.'],
    { maxBuffer: 64 * 1024 * 1024 },
  );
  return parseGitLog(stdout);
}
