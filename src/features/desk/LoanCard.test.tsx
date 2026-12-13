// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LANGUAGE_COOKIE, type Language } from '@/shared/i18n/language';
import { LoanCard } from './LoanCard';

// The language cookie the request carries, read by the real `getMessages`.
let language: Language = 'fr';
vi.mock('next/headers', () => ({
  cookies: async () => ({ get: (name: string) => (name === LANGUAGE_COOKIE ? { value: language } : undefined) }),
  headers: async () => new Headers(),
}));

afterEach(() => {
  cleanup();
  language = 'fr';
});

const today = new Date(2026, 11, 11);

async function stamps(months: { month: string; files: number }[]) {
  render(await LoanCard({ months, today }));
  const table = screen.getByRole('table');
  const labels = within(table)
    .getAllByRole('columnheader')
    .map((th) => th.textContent);
  const cells = within(table)
    .getAllByRole('cell')
    .map((td) => td.firstElementChild as HTMLElement);
  return labels.map((label, i) => ({
    label,
    files: cells[i]?.textContent,
    quiet: cells[i]?.dataset.quiet === 'true',
    title: cells[i]?.title,
  }));
}

describe('LoanCard', () => {
  it('stamps the twelve calendar months ending this month, oldest first, with empty months at 0', async () => {
    const card = await stamps([
      { month: '2026-01', files: 40 },
      { month: '2026-12', files: 118 },
    ]);
    expect(card.map((s) => s.label)).toEqual([
      'janv.',
      'févr.',
      'mars',
      'avr.',
      'mai',
      'juin',
      'juil.',
      'août',
      'sept.',
      'oct.',
      'nov.',
      'déc.',
    ]);
    expect(card.map((s) => s.files)).toEqual(['40', '0', '0', '0', '0', '0', '0', '0', '0', '0', '0', '118']);
  });

  it('leaves out the activity older than twelve months', async () => {
    const card = await stamps([
      { month: '2025-12', files: 900 },
      { month: '2026-12', files: 5 },
    ]);
    expect(card[0]).toMatchObject({ label: 'janv.', files: '0' });
    expect(card.map((s) => s.files)).not.toContain('900');
  });

  it('marks as quiet the months under a tenth of the busiest one', async () => {
    const card = await stamps([
      { month: '2026-10', files: 9 },
      { month: '2026-11', files: 10 },
      { month: '2026-12', files: 100 },
    ]);
    expect(card.slice(-3).map((s) => s.quiet)).toEqual([true, false, false]);
    expect(card[0]?.quiet).toBe(true);
  });

  it('says on each stamp how many notes were created in its month', async () => {
    const card = await stamps([
      { month: '2026-11', files: 1 },
      { month: '2026-12', files: 118 },
    ]);
    expect(card.slice(-3).map((stamp) => stamp.title)).toEqual([
      '0 note créée en octobre 2026',
      '1 note créée en novembre 2026',
      '118 notes créées en décembre 2026',
    ]);
  });

  it('says it in English too', async () => {
    language = 'en';
    expect((await stamps([{ month: '2026-12', files: 1 }])).at(-1)?.title).toBe('1 note created in December 2026');
  });

  it('writes the count in the tooltip as on the stamp', async () => {
    language = 'en';
    expect((await stamps([{ month: '2026-12', files: 2345 }])).at(-1)?.title).toBe(
      '2,345 notes created in December 2026',
    );
  });

  it('marks every month as quiet when nothing moved all year', async () => {
    expect((await stamps([])).every((s) => s.quiet)).toBe(true);
  });

  it('names the months and writes the figures in the interface language', async () => {
    language = 'en';
    const card = await stamps([{ month: '2026-12', files: 1234 }]);
    expect(card.map((s) => s.label)).toEqual([
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ]);
    expect(card[11]?.files).toBe('1,234');
  });
});
