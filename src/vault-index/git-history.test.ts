import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tempVault } from '@/testing/temp-vault';
import { gitDays, gitReaders, readGitActivity, readGitCreations, readGitHead } from './git-history';

// The site's own reading, with the system's git over real repositories, is covered by activity.test.ts.

/** A git of one's own, outside the PATH: a script that answers `rev-parse` and `log` as told. */
function gitAt({ log = '' }: { log?: string }): string {
  const program = join(tempVault({}), 'my git');
  writeFileSync(program, `#!/bin/sh\ncase "$*" in *rev-parse*) echo abc123;; *) ${log};; esac\n`);
  chmodSync(program, 0o755);
  return program;
}

const ONE_DAY = "printf '@2026-12-10\\n\\nIndex.md\\nTODO.md\\nscan.png\\n'";

describe('the history read by the git its caller names (ADR 0050)', () => {
  it('starts the program at that path, for the commit and for both counts', async () => {
    const program = gitAt({ log: ONE_DAY });
    expect(await readGitHead('/vault', { program })).toBe('abc123');
    expect(Object.fromEntries(await readGitActivity('/vault', { program }))).toEqual({ '2026-12-10': 2 });
    expect(Object.fromEntries(await readGitCreations('/vault', { program }))).toEqual({ '2026-12-10': 2 });
  });

  it('gives up on a program that takes too long', async () => {
    const program = gitAt({ log: 'exec sleep 5' });
    await expect(readGitActivity('/vault', { program, timeoutMs: 50 })).rejects.toThrow();
  });
});

describe('what a caller sets for the git it names', () => {
  it('is its environment', async () => {
    const program = gitAt({ log: 'printf \'@%s\\nIndex.md\\n\' "$DAY"' });
    const days = await readGitActivity('/vault', { program, env: { ...process.env, DAY: '2026-12-11' } });
    expect(Object.fromEntries(days)).toEqual({ '2026-12-11': 1 });
  });

  it('is when to stop it, and the longest answer it may give', async () => {
    const stop = new AbortController();
    const asked = readGitActivity('/vault', { program: gitAt({ log: 'exec sleep 5' }), signal: stop.signal });
    stop.abort();
    await expect(asked).rejects.toThrow(/abort/i);
    const options = { program: gitAt({ log: ONE_DAY }), maxBytes: 3 };
    await expect(readGitActivity('/vault', options)).rejects.toThrow(/maxBuffer/);
    await expect(readGitHead('/vault', options)).rejects.toThrow(/maxBuffer/);
  });
});

describe('the days of a history, kept until the next commit', () => {
  it('are counted by the program named', async () => {
    const git = gitReaders('creations', { program: gitAt({ log: ONE_DAY }) });
    expect(Object.fromEntries((await gitDays('/counted', 'creations', git)) ?? [])).toEqual({ '2026-12-10': 2 });
  });

  it('are asked for again after a reading that was stopped, before any new commit', async () => {
    const git = gitReaders('activity', { program: gitAt({ log: ONE_DAY }) });
    const stopped = gitReaders('activity', { signal: AbortSignal.abort() });
    expect(await gitDays('/stopped', 'activity', { head: git.head, log: stopped.log })).toBeNull();
    expect(Object.fromEntries((await gitDays('/stopped', 'activity', git)) ?? [])).toEqual({ '2026-12-10': 2 });
  });

  it('are none when the history cannot be read, and an error when there is no such program or no history', async () => {
    const failing = gitReaders('activity', { program: gitAt({ log: 'exit 1' }) });
    expect(await gitDays('/unreadable', 'activity', failing)).toBeNull();
    const missing = gitReaders('activity', { program: join(tempVault({}), 'git') });
    await expect(gitDays('/no-program', 'activity', missing)).rejects.toThrow();
    await expect(gitDays(tempVault({}), 'activity', gitReaders('activity'))).rejects.toThrow();
  });
});

describe("a repository's own settings", () => {
  it('start none of the programs they name', async () => {
    const vault = signedVault();
    const { program, starts } = traced();
    for (const name of ['core.fsmonitor', 'core.pager', 'diff.external', 'gpg.program', 'core.sshCommand', 'pager.log'])
      gitIn(vault, ['config', name, program]);
    gitIn(vault, ['config', 'log.showSignature', 'true']);
    expect(await readGitHead(vault)).toMatch(/^[0-9a-f]{40}$/);
    expect(Object.fromEntries(await readGitActivity(vault))).toEqual({ '2026-12-10': 1 });
    expect(Object.fromEntries(await readGitCreations(vault))).toEqual({ '2026-12-10': 1 });
    expect(starts()).toEqual([]);
  });
});

function gitIn(vault: string, args: string[], input = ''): string {
  const day = '2026-12-10T12:00:00+00:00';
  const env = { ...process.env, GIT_AUTHOR_DATE: day, GIT_COMMITTER_DATE: day };
  const who = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];
  return execFileSync('git', ['-C', vault, ...who, ...args], { env, input, encoding: 'utf8' });
}

/** One note, committed with a signature that git would ask a program to check. */
function signedVault(): string {
  const vault = tempVault({ 'Index.md': 'v1' });
  gitIn(vault, ['init', '-q']);
  gitIn(vault, ['add', '-A']);
  gitIn(vault, ['commit', '-qm', 'Kept']);
  const [head, ...message] = gitIn(vault, ['cat-file', 'commit', 'HEAD']).split('\n\n');
  const signature = 'gpgsig -----BEGIN PGP SIGNATURE-----\n \n AAAA\n -----END PGP SIGNATURE-----';
  const signed = `${head}\n${signature}\n\n${message.join('\n\n')}`;
  gitIn(vault, ['update-ref', 'HEAD', gitIn(vault, ['hash-object', '-t', 'commit', '-w', '--stdin'], signed).trim()]);
  return vault;
}

/** A program that leaves a trace each time it is started. */
function traced(): { program: string; starts: () => string[] } {
  const folder = tempVault({});
  const [program, trace] = [join(folder, 'program'), join(folder, 'trace')];
  writeFileSync(program, `#!/bin/sh\necho "$@" >> "${trace}"\n`);
  chmodSync(program, 0o755);
  return { program, starts: () => (existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : []) };
}
