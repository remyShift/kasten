import { execFileSync } from 'node:child_process';
import { mkdirSync, renameSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { VaultSettings } from '@/settings/settings';
import { readVaultActivity, readVaultCreations } from './activity';
import { indexFolder, indexVault, tempVault, writeFiles, type IndexedVault } from '@/testing/temp-vault';

// Month totals of this activity (summed per month, oldest first) are covered by
// src/features/registers/registers-data.test.ts, "sums the activity per month".

/** A vault that is a real git repository; `commit` writes files and commits them on a given day. */
function gitVault() {
  const dir = tempVault({});
  const git = (args: string[], date = '2026-01-01T12:00:00+00:00') =>
    execFileSync(
      'git',
      ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args],
      {
        env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
      },
    );
  git(['init', '-q']);
  return {
    dir,
    commit(day: string, files: Record<string, string>) {
      writeFiles(dir, files);
      git(['add', '-A']);
      git(['commit', '-qm', `on ${day}`], `${day}T12:00:00+00:00`);
    },
    move(day: string, from: string, to: string) {
      mkdirSync(join(dir, to, '..'), { recursive: true });
      renameSync(join(dir, from), join(dir, to));
      git(['add', '-A']);
      git(['commit', '-qm', `move on ${day}`], `${day}T12:00:00+00:00`);
    },
  };
}

const activityOf = async (vault: IndexedVault) => Object.fromEntries(await readVaultActivity(vault.db, vault.settings));
const creationsOf = async (vault: IndexedVault) =>
  Object.fromEntries(await readVaultCreations(vault.db, vault.settings));

describe('activity read from the git history', () => {
  it('counts the notes touched per day across commits, attachments left out', async () => {
    const repo = gitVault();
    repo.commit('2026-11-02', { 'Index.md': 'v1' });
    repo.commit('2026-12-10', { 'Knowledge/Blind spots.md': 'v1', 'Images/x.png': 'png' });
    repo.commit('2026-12-10', { 'TODO.md': 'v1' });
    expect(await activityOf(await indexFolder(repo.dir))).toEqual({ '2026-12-10': 2, '2026-11-02': 1 });
  });

  it('counts a note once per day even when several commits touch it (auto-commit plugins)', async () => {
    const repo = gitVault();
    repo.commit('2026-12-09', { 'TODO.md': 'v1' });
    repo.commit('2026-12-10', { 'TODO.md': 'v2' });
    repo.commit('2026-12-10', { 'TODO.md': 'v3' });
    expect(await activityOf(await indexFolder(repo.dir))).toEqual({ '2026-12-10': 1, '2026-12-09': 1 });
  });

  it('does not mistake a note whose name looks like a day marker for a new day', async () => {
    const repo = gitVault();
    repo.commit('2026-12-10', { '@People.md': 'x', '@2026-01-01.md': 'y', 'Index.md': 'z' });
    expect(await activityOf(await indexFolder(repo.dir))).toEqual({ '2026-12-10': 3 });
  });

  it('sees a new commit on the next read', async () => {
    const repo = gitVault();
    repo.commit('2026-12-10', { 'Index.md': 'v1' });
    const vault = await indexFolder(repo.dir);
    expect(await activityOf(vault)).toEqual({ '2026-12-10': 1 });
    repo.commit('2026-12-11', { 'Index.md': 'v2' });
    expect(await activityOf(vault)).toEqual({ '2026-12-10': 1, '2026-12-11': 1 });
  });
});

describe('creations read from the git history', () => {
  it('counts each note on the day it first appeared, not again when it is edited or moved', async () => {
    const repo = gitVault();
    repo.commit('2026-11-02', { 'Index.md': 'a note long enough for git to see it moved, not replaced' });
    repo.commit('2026-12-10', { 'Index.md': 'edited, still long enough to be seen moved', 'TODO.md': 'v1' });
    repo.move('2026-12-11', 'Index.md', 'Knowledge/Index.md');
    repo.commit('2026-12-12', { 'Images/x.png': 'png' });
    expect(await creationsOf(await indexFolder(repo.dir))).toEqual({ '2026-11-02': 1, '2026-12-10': 1 });
  });
});

describe('creations with a fake git history', () => {
  let vault: IndexedVault;
  let vaults = 0;
  const settings = (): VaultSettings => ({ ...vault.settings, vaultDir: `/creations-${++vaults}`, activity: 'git' });

  beforeAll(async () => {
    vault = await indexVault({ 'Morning.md': 'a', 'Evening.md': 'b' });
    vault.db.prepare('UPDATE notes SET birthtime_ms = ?').run(new Date(2026, 3, 2, 10).getTime());
  });

  it('keeps its history apart from the activity read from the same commit', async () => {
    const sameVault = settings();
    const touched = { head: async () => 'aaa', log: async () => new Map([['2026-12-10', 7]]) };
    const created = { head: async () => 'aaa', log: async () => new Map([['2026-12-10', 2]]) };
    expect(Object.fromEntries(await readVaultActivity(vault.db, sameVault, touched))).toEqual({ '2026-12-10': 7 });
    expect(Object.fromEntries(await readVaultCreations(vault.db, sameVault, created))).toEqual({ '2026-12-10': 2 });
  });

  it("falls back to the notes' birth times, one per note on its local day, without a usable history", async () => {
    const noRepo = { head: () => Promise.reject(new Error('not a git repository')), log: async () => new Map() };
    expect(Object.fromEntries(await readVaultCreations(vault.db, settings(), noRepo))).toEqual({ '2026-04-02': 2 });
    const answering = { head: async () => 'aaa', log: async () => new Map([['2000-01-01', 1]]) };
    expect(
      Object.fromEntries(await readVaultCreations(vault.db, { ...settings(), activity: 'mtime' }, answering)),
    ).toEqual({ '2026-04-02': 2 });
  });
});

describe('activity with a fake git history', () => {
  let vault: IndexedVault;
  let vaults = 0;
  // Each test gets its own vault folder name, so the history cache never carries over.
  const settings = (): VaultSettings => ({ ...vault.settings, vaultDir: `/vault-${++vaults}`, activity: 'git' });
  const fromMtimes = { '2026-06-11': 2 };

  beforeAll(async () => {
    vault = await indexVault({ 'Morning.md': 'a', 'Evening.md': 'b' });
    utimesSync(join(vault.vaultDir, 'Morning.md'), new Date(2026, 5, 11, 9), new Date(2026, 5, 11, 9));
    utimesSync(join(vault.vaultDir, 'Evening.md'), new Date(2026, 5, 11, 18), new Date(2026, 5, 11, 18));
    await vault.rebuild();
  });

  it('reads the git history once per commit, again when the vault gets a new commit', async () => {
    let head = 'aaa';
    let logs = 0;
    const git = { head: async () => head, log: async () => new Map([['2026-12-10', ++logs]]) };
    const s = settings();
    expect(Object.fromEntries(await readVaultActivity(vault.db, s, git))).toEqual({ '2026-12-10': 1 });
    expect(Object.fromEntries(await readVaultActivity(vault.db, s, git))).toEqual({ '2026-12-10': 1 });
    expect(logs).toBe(1);
    head = 'bbb';
    expect(Object.fromEntries(await readVaultActivity(vault.db, s, git))).toEqual({ '2026-12-10': 2 });
  });

  it('falls back to modification times, one touch per note on its local day, when the history is too slow or unreadable', async () => {
    const slow = { head: async () => 'aaa', log: () => Promise.reject(new Error('timed out')) };
    expect(Object.fromEntries(await readVaultActivity(vault.db, settings(), slow))).toEqual(fromMtimes);
    const noRepo = { head: () => Promise.reject(new Error('not a git repository')), log: async () => new Map() };
    expect(Object.fromEntries(await readVaultActivity(vault.db, settings(), noRepo))).toEqual(fromMtimes);
  });

  it('does not read a too slow history again until the vault gets a new commit', async () => {
    let head = 'aaa';
    let logs = 0;
    const slow = { head: async () => head, log: () => (logs++, Promise.reject(new Error('timed out'))) };
    const s = settings();
    await readVaultActivity(vault.db, s, slow);
    expect(Object.fromEntries(await readVaultActivity(vault.db, s, slow))).toEqual(fromMtimes);
    expect(logs).toBe(1);
    head = 'bbb';
    await readVaultActivity(vault.db, s, slow);
    expect(logs).toBe(2);
  });

  it('shares one read of the history between pages asked at the same time', async () => {
    let logs = 0;
    const git = { head: async () => 'aaa', log: async () => (logs++, new Map([['2026-12-10', 1]])) };
    const s = settings();
    await Promise.all([
      readVaultActivity(vault.db, s, git),
      readVaultActivity(vault.db, s, git),
      readVaultActivity(vault.db, s, git),
    ]);
    expect(logs).toBe(1);
  });

  // A history that would answer if asked: getting the modification times shows git was left alone.
  const answering = { head: async () => 'aaa', log: async () => new Map([['2000-01-01', 1]]) };

  it('uses modification times when the settings say so, without asking git', async () => {
    expect(
      Object.fromEntries(await readVaultActivity(vault.db, { ...settings(), activity: 'mtime' }, answering)),
    ).toEqual(fromMtimes);
  });

  it('uses modification times when the vault is not a git repository', async () => {
    expect(Object.fromEntries(await readVaultActivity(vault.db, vault.settings, answering))).toEqual(fromMtimes);
  });
});
