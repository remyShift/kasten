import { describe, expect, it } from 'vitest';
import { loanStamps } from './loan-card';

describe('loanStamps', () => {
  const months = [
    { month: '2026-04', files: 1764 },
    { month: '2026-10', files: 11 },
    { month: '2026-12', files: 118 },
  ];

  it('labels months in the requested locale and flags quiet months (under a tenth of the busiest)', () => {
    expect(loanStamps(months, 'fr', 12)).toEqual([
      { label: 'avr.', files: 1764, quiet: false },
      { label: 'oct.', files: 11, quiet: true },
      { label: 'déc.', files: 118, quiet: true },
    ]);
  });

  it('keeps only the most recent months', () => {
    expect(loanStamps(months, 'en', 2).map((s) => s.label)).toEqual(['Oct', 'Dec']);
  });

  it('returns nothing without activity', () => {
    expect(loanStamps([], 'en', 12)).toEqual([]);
  });
});
