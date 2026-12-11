import { describe, expect, it } from 'vitest';
import { loanStamps } from './loan-card';

describe('loanStamps', () => {
  const today = new Date(2026, 11, 11);

  it('covers the calendar months ending this month, filling quiet months with zero', () => {
    const stamps = loanStamps([{ month: '2026-10', files: 11 }, { month: '2026-12', files: 118 }], 'fr', 3, today);
    expect(stamps).toEqual([
      { label: 'oct.', files: 11, quiet: true },
      { label: 'nov.', files: 0, quiet: true },
      { label: 'déc.', files: 118, quiet: false },
    ]);
  });

  it('ignores activity older than the window', () => {
    const stamps = loanStamps([{ month: '2024-03', files: 900 }, { month: '2026-12', files: 5 }], 'en', 2, today);
    expect(stamps).toEqual([
      { label: 'Nov', files: 0, quiet: true },
      { label: 'Dec', files: 5, quiet: false },
    ]);
  });

  it('flags as quiet the months under a tenth of the busiest', () => {
    const stamps = loanStamps([{ month: '2026-11', files: 9 }, { month: '2026-12', files: 100 }], 'en', 2, today);
    expect(stamps.map((s) => s.quiet)).toEqual([true, false]);
  });
});
