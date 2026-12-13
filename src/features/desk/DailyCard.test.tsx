// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { DailyCard } from './DailyCard';

vi.mock('next/headers', () => ({
  cookies: async () => ({ get: () => undefined }),
  headers: async () => new Headers({ 'accept-language': 'fr-FR' }),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));

afterEach(cleanup);

const today = new Date(2026, 11, 11);
const href = 'obsidian://open?vault=v&file=f';

describe('DailyCard', () => {
  it("nudges towards today's daily, recalling the last one", async () => {
    render(await DailyCard({ today, daily: { exists: false, lastDate: new Date(2026, 5, 11), started: true, href } }));
    expect(screen.getByText('Pas encore commencé')).toBeTruthy();
    expect(screen.getByText(/le dernier date du/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Daily du jour' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Ouvrir dans Obsidian' }).getAttribute('href')).toBe(href);
  });

  it('invites to start the first one when the vault has none yet, with nothing to open in Obsidian', async () => {
    render(await DailyCard({ today, daily: { exists: false, lastDate: null, started: false, href } }));
    expect(screen.getByText(fr.desk.dailyFirstTitle)).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.desk.dailyFirst })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('does not call it a first daily once dailies were started, even with no last one to recall', async () => {
    render(await DailyCard({ today, daily: { exists: false, lastDate: null, started: true, href } }));
    expect(screen.getByText('Pas encore commencé')).toBeTruthy();
    expect(screen.queryByText(fr.desk.dailyFirstTitle)).toBeNull();
    expect(screen.getByRole('button', { name: 'Daily du jour' })).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('suggests turning daily notes on when they are not set up, with no button that would fail', async () => {
    render(await DailyCard({ today, daily: null }));
    expect(screen.getByText(fr.desk.dailyOffTitle)).toBeTruthy();
    expect(screen.getByText(fr.desk.dailyOffHint)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
