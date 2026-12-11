import Database from 'better-sqlite3';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { VaultSettings } from '@/settings/settings';
import { activityFromMtimes, monthlyTotals, parseGitLog, readGitActivity, readGitHead, readVaultActivity } from './activity';
import { applyGraphSchema } from './graph-store';

const LOG = ['@2026-12-10', '', 'Knowledge/Blind spots.md', 'Images/x.png', '@2026-12-10', '', 'TODO.md', '@2026-11-02', '', 'Index.md', ''].join('\n');

describe('parseGitLog', () => {
  it('counts markdown files touched per day across commits', () => {
    expect(Object.fromEntries(parseGitLog(LOG))).toEqual({ '2026-12-10': 2, '2026-11-02': 1 });
  });

  it('counts a file once per day even when several commits touch it (auto-commit plugins)', () => {
    const log = ['@2026-12-10', '', 'TODO.md', '@2026-12-10', '', 'TODO.md', '@2026-12-09', '', 'TODO.md'].join('\n');
    expect(Object.fromEntries(parseGitLog(log))).toEqual({ '2026-12-10': 1, '2026-12-09': 1 });
  });
});

describe('parseGitLog with unusual file names', () => {
  it('does not mistake a file name starting with @ for a day marker', () => {
    const log = ['@2026-12-10', '', '@People.md', 'Index.md'].join('\n');
    expect(Object.fromEntries(parseGitLog(log))).toEqual({ '2026-12-10': 2 });
  });
});

describe('activityFromMtimes', () => {
  it('buckets modification times by local day', () => {
    const days = activityFromMtimes([new Date(2026, 11, 10, 9).getTime(), new Date(2026, 11, 10, 18).getTime()]);
    expect(Object.fromEntries(days)).toEqual({ '2026-12-10': 2 });
  });
});

describe('monthlyTotals', () => {
  it('sums by month, oldest first', () => {
    expect(monthlyTotals(parseGitLog(LOG))).toEqual([
      { month: '2026-11', files: 1 },
      { month: '2026-12', files: 2 },
    ]);
  });
});

describe('readVaultActivity', () => {
  const db = new Database(':memory:');
  applyGraphSchema(db);
  db.prepare("INSERT INTO notes (path, title, folder, drawer, words, mtime_ms) VALUES ('a.md', 'a', '', NULL, 1, ?)").run(new Date(2026, 5, 11, 9).getTime());
  let vaults = 0;
  const settings = () => ({ vaultDir: `/vault-${++vaults}`, activity: 'git' }) as VaultSettings;
  const fromMtimes = { '2026-06-11': 1 };

  it('reads the git history once per commit, again when the vault gets a new commit', async () => {
    let head = 'aaa';
    let logs = 0;
    const git = { head: async () => head, log: async () => new Map([['2026-12-10', ++logs]]) };
    const vault = settings();
    expect(Object.fromEntries(await readVaultActivity(db, vault, git))).toEqual({ '2026-12-10': 1 });
    expect(Object.fromEntries(await readVaultActivity(db, vault, git))).toEqual({ '2026-12-10': 1 });
    expect(logs).toBe(1);
    head = 'bbb';
    expect(Object.fromEntries(await readVaultActivity(db, vault, git))).toEqual({ '2026-12-10': 2 });
  });

  it('falls back to modification times when the history is too slow or unreadable', async () => {
    const slow = { head: async () => 'aaa', log: () => Promise.reject(new Error('timed out')) };
    expect(Object.fromEntries(await readVaultActivity(db, settings(), slow))).toEqual(fromMtimes);
    const noRepo = { head: () => Promise.reject(new Error('not a git repository')), log: async () => new Map() };
    expect(Object.fromEntries(await readVaultActivity(db, settings(), noRepo))).toEqual(fromMtimes);
  });

  it('does not read a too slow history again until the vault gets a new commit', async () => {
    let head = 'aaa';
    let logs = 0;
    const slow = { head: async () => head, log: () => (logs++, Promise.reject(new Error('timed out'))) };
    const vault = settings();
    await readVaultActivity(db, vault, slow);
    expect(Object.fromEntries(await readVaultActivity(db, vault, slow))).toEqual(fromMtimes);
    expect(logs).toBe(1);
    head = 'bbb';
    await readVaultActivity(db, vault, slow);
    expect(logs).toBe(2);
  });

  it('shares one read of the history between pages asked at the same time', async () => {
    let logs = 0;
    const git = { head: async () => 'aaa', log: async () => (logs++, new Map([['2026-12-10', 1]])) };
    const vault = settings();
    await Promise.all([readVaultActivity(db, vault, git), readVaultActivity(db, vault, git), readVaultActivity(db, vault, git)]);
    expect(logs).toBe(1);
  });

  it('uses modification times when the settings say so, without asking git', async () => {
    const never = { head: () => Promise.reject(new Error('git was asked')), log: () => Promise.reject(new Error('git was asked')) };
    expect(Object.fromEntries(await readVaultActivity(db, { ...settings(), activity: 'mtime' }, never))).toEqual(fromMtimes);
  });
});

describe('git readers', () => {
  it('read the head commit and the history of a real repository', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tiroir-git-'));
    const git = (...args: string[]) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', ...args]);
    git('init', '-q');
    writeFileSync(join(dir, 'Note.md'), 'x');
    git('add', '.');
    git('commit', '-qm', 'one');
    expect(await readGitHead(dir)).toMatch(/^[0-9a-f]{40}$/);
    expect([...(await readGitActivity(dir)).values()]).toEqual([1]);
  });
});
