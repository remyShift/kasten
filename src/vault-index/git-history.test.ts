import { chmodSync, writeFileSync } from 'node:fs';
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

describe('the days of a history, kept until the next commit', () => {
  it('are counted by the program named', async () => {
    const git = gitReaders('creations', { program: gitAt({ log: ONE_DAY }) });
    expect(Object.fromEntries((await gitDays('/counted', 'creations', git)) ?? [])).toEqual({ '2026-12-10': 2 });
  });

  it('are none when the history cannot be read, and an error when there is no such program or no history', async () => {
    const failing = gitReaders('activity', { program: gitAt({ log: 'exit 1' }) });
    expect(await gitDays('/unreadable', 'activity', failing)).toBeNull();
    const missing = gitReaders('activity', { program: join(tempVault({}), 'git') });
    await expect(gitDays('/no-program', 'activity', missing)).rejects.toThrow();
    await expect(gitDays(tempVault({}), 'activity', gitReaders('activity'))).rejects.toThrow();
  });
});
