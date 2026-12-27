import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

export type DayCount = 'activity' | 'creations';

export interface GitOptions {
  program?: string | undefined;
  timeoutMs?: number | undefined;
  env?: NodeJS.ProcessEnv | undefined;
  signal?: AbortSignal | undefined;
  maxBytes?: number | undefined;
}

export interface GitReaders {
  head: (vaultDir: string) => Promise<string>;
  log: (vaultDir: string) => Promise<Map<string, number>>;
}

export function gitReaders(count: DayCount, options: GitOptions = {}): GitReaders {
  const readDays = count === 'activity' ? readGitActivity : readGitCreations;
  return { head: (dir) => readGitHead(dir, options), log: (dir) => readDays(dir, options) };
}

// A vault with auto-commits can hold tens of thousands of commits: read the history once per commit, not per page.
// The read itself is kept, not only its result: pages asked together share it, and a history too slow to read
// is not tried again (pages count modification times) until the vault gets a new commit.
const CACHE_KEY = Symbol.for('kasten.git-activity');
type Reading = Promise<Map<string, number> | 'unreadable' | 'stopped'>;
const holder = globalThis as typeof globalThis & { [CACHE_KEY]?: Map<string, { head: string; reading: Reading }> };
const cache = (holder[CACHE_KEY] ??= new Map());

export async function gitDays(
  vaultDir: string,
  count: DayCount,
  git: GitReaders = gitReaders(count),
): Promise<Map<string, number> | null> {
  const head = await git.head(vaultDir);
  const key = `${count}\0${vaultDir}`;
  const shared = cache.get(key);
  if (shared?.head === head) {
    const days = await shared.reading;
    // Stopped by the caller that started it, not by this one, which asks for its own.
    return days === 'stopped' ? gitDays(vaultDir, count, git) : daysOrNull(days);
  }
  const reading = git.log(vaultDir).catch(whyNoDays);
  cache.set(key, { head, reading });
  const days = await reading;
  if (days === 'stopped' && cache.get(key)?.reading === reading) cache.delete(key);
  return daysOrNull(days);
}

const whyNoDays = (error: unknown) =>
  error instanceof Error && error.name === 'AbortError' ? 'stopped' : 'unreadable';

const daysOrNull = (days: Awaited<Reading>) => (typeof days === 'string' ? null : days);

const SYSTEM_GIT = 'git';
const GIT_LOG_TIMEOUT_MS = 5_000;
const GIT_HEAD_TIMEOUT_MS = 2_000;
const MAX_LOG_BYTES = 67_108_864;

/**
 * A repository has settings of its own, which can name programs for git to start and addresses for it to
 * fetch from: these leave it none. `protocol.allow` only counts for a protocol the repository says nothing
 * of, so each is named too.
 */
const HARMLESS = [
  'core.fsmonitor=false',
  'log.showSignature=false',
  'protocol.allow=never',
  'safe.bareRepository=explicit',
  ...['ext', 'file', 'git', 'http', 'https', 'ssh'].map((protocol) => `protocol.${protocol}.allow=never`),
].flatMap((setting) => ['-c', setting]);

/** A partial clone fetches what it lacks as it is read. An older git does not know this and only has the settings above. */
const NO_FETCH = { GIT_NO_LAZY_FETCH: '1' };

export async function readGitHead(vaultDir: string, options: GitOptions = {}): Promise<string> {
  const output = await askGit(vaultDir, ['rev-parse', 'HEAD'], {
    ...options,
    timeoutMs: options.timeoutMs ?? GIT_HEAD_TIMEOUT_MS,
  });
  return output.trim();
}

export function readGitActivity(vaultDir: string, options?: GitOptions): Promise<Map<string, number>> {
  return readGitLog(vaultDir, ['--no-renames'], options);
}

/**
 * A moved note is seen as moved (`-M`, whatever the vault's own git config says), so it is not counted
 * again as added.
 */
export function readGitCreations(vaultDir: string, options?: GitOptions): Promise<Map<string, number>> {
  return readGitLog(vaultDir, ['-M', '--diff-filter=A'], options);
}

async function readGitLog(vaultDir: string, filter: string[], options: GitOptions = {}): Promise<Map<string, number>> {
  const format = ['--name-only', '--format=@%ad', '--date=short'];
  const harmless = ['--no-show-signature', '--no-ext-diff', '--no-textconv'];
  const args = ['-c', 'core.quotepath=false', 'log', ...format, ...harmless, ...filter, '--', '.'];
  return parseGitLog(await askGit(vaultDir, args, { ...options, timeoutMs: options.timeoutMs ?? GIT_LOG_TIMEOUT_MS }));
}

const run = promisify(execFile);

async function askGit(
  vaultDir: string,
  args: string[],
  { program = SYSTEM_GIT, timeoutMs, env = process.env, signal, maxBytes = MAX_LOG_BYTES }: GitOptions,
): Promise<string> {
  const { stdout } = await run(program, ['-C', vaultDir, ...HARMLESS, ...args], {
    timeout: timeoutMs,
    env: { ...env, ...NO_FETCH },
    signal,
    maxBuffer: maxBytes,
  });
  return stdout;
}

const DAY_MARKER = /^@\d{4}-\d{2}-\d{2}$/;

export function parseGitLog(output: string): Map<string, number> {
  const files = new Map<string, Set<string>>();
  let ofDay = new Set<string>();
  for (const line of output.split('\n')) {
    if (DAY_MARKER.test(line)) {
      ofDay = files.get(line.slice(1)) ?? new Set();
      files.set(line.slice(1), ofDay);
    } else if (line.endsWith('.md')) ofDay.add(line);
  }
  const touched = [...files].filter(([, paths]) => paths.size > 0);
  return new Map(touched.map(([day, paths]) => [day, paths.size]));
}
