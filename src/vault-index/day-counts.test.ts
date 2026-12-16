import { utimesSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { activityByFileDate, creationsByFileDate, monthlyTotals } from './day-counts';

const at = (day: number, hour: number) => new Date(2026, 3, day, hour);

describe('notes counted by the dates of their files', () => {
  it('counts each note once, on the local day its file was created', async () => {
    const { db } = await indexVault({ 'Morning.md': 'a', 'Evening.md': 'b', 'Next day.md': 'c' });
    const setBirth = db.prepare('UPDATE notes SET birthtime_ms = ? WHERE path = ?');
    setBirth.run(at(2, 0).getTime(), 'Morning.md');
    setBirth.run(at(2, 23).getTime(), 'Evening.md');
    setBirth.run(at(3, 0).getTime(), 'Next day.md');
    expect(Object.fromEntries(creationsByFileDate(db))).toEqual({ '2026-04-02': 2, '2026-04-03': 1 });
  });

  it('counts each note once, on the local day its file last changed', async () => {
    const vault = await indexVault({ 'Morning.md': 'a', 'Evening.md': 'b' });
    utimesSync(join(vault.vaultDir, 'Morning.md'), at(2, 9), at(2, 9));
    utimesSync(join(vault.vaultDir, 'Evening.md'), at(5, 18), at(5, 18));
    await vault.rebuild();
    expect(Object.fromEntries(activityByFileDate(vault.db))).toEqual({ '2026-04-02': 1, '2026-04-05': 1 });
  });

  it('counts nothing in an empty vault', async () => {
    const { db } = await indexVault({});
    expect(creationsByFileDate(db).size).toBe(0);
  });
});

describe('days summed by month', () => {
  it('gives the months oldest first, without the empty ones', () => {
    const days = new Map([
      ['2026-12-10', 2],
      ['2026-02-01', 1],
      ['2026-12-11', 3],
    ]);
    expect(monthlyTotals(days)).toEqual([
      { month: '2026-02', files: 1 },
      { month: '2026-12', files: 5 },
    ]);
  });
});
