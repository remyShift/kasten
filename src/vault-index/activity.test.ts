import { describe, expect, it } from 'vitest';
import { activityFromMtimes, monthlyTotals, parseGitLog } from './activity';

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
