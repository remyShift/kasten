// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr, type Messages } from '@/shared/i18n/fr';
import { LoanCard } from './LoanCard';

let messages: Messages = fr;
vi.mock('@/shared/i18n/server', () => ({ getMessages: async () => messages }));

afterEach(() => {
  cleanup();
  messages = fr;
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
  return labels.map((label, i) => ({ label, files: cells[i].textContent, quiet: cells[i].dataset.quiet === 'true' }));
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
    expect(card[0].quiet).toBe(true);
  });

  it('marks every month as quiet when nothing moved all year', async () => {
    expect((await stamps([])).every((s) => s.quiet)).toBe(true);
  });

  it('names the months and writes the figures in the interface language', async () => {
    messages = en;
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
    expect(card[11].files).toBe('1,234');
  });
});
