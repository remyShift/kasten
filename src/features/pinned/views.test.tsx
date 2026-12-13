// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr } from '@/shared/i18n/fr';
import type { Properties } from '@/vault-index/frontmatter';
import { FollowUpsView } from './FollowUpsView';
import { HistoryView } from './HistoryView';
import type { PinnedTask } from './pinned-data';
import { followUpsDue } from './task-days';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

const task = (title: string, properties: Properties, modified = '2026-12-12'): PinnedTask => ({
  path: `Jobs/${title}.md`,
  title,
  status: String(properties.status),
  rawStatus: properties.status!,
  properties,
  modified,
  href: `/notes/Jobs/${title}`,
});
const TASKS = [
  task('Acme', { status: 'Applied', history: ['2026-12-08 Found', '2026-12-09 Applied'] }),
  task('Globex', { status: 'Interview', history: ['2026-12-09 Found'] }, '2026-12-11'),
];
const COLUMNS = ['Found', 'Applied', 'Interview'];

describe('HistoryView', () => {
  it('lists the status changes of every task under their day, newest first, linking each task', () => {
    render(<HistoryView tasks={TASKS} today="2026-12-12" messages={fr} />);
    const days = screen.getAllByRole('region');
    expect(days.map((day) => day.getAttribute('aria-label'))).toEqual([
      'vendredi 11 décembre',
      'mercredi 9 décembre',
      'mardi 8 décembre',
    ]);
    expect(within(days[0]!).getByRole('listitem').textContent).toMatch(/^Interview : Globex/);
    expect(within(days[0]!).getByTitle(/hors de Kasten/)).toBeTruthy();
    expect(
      within(days[1]!)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Applied : Acme', 'Found : Globex']);
    expect(within(days[1]!).getByRole('link', { name: 'Acme' }).getAttribute('href')).toBe('/notes/Jobs/Acme');
  });

  it('dates a task without any history by its note, so every task shows on some day', () => {
    render(<HistoryView tasks={[task('Hooli', { status: 'Found' }, '2026-12-05')]} today="2026-12-12" messages={en} />);
    expect(screen.getByRole('region', { name: 'Saturday, December 5' }).textContent).toMatch(
      /^Saturday, December 5Found: Hooli/,
    );
  });
});

describe('FollowUpsView', () => {
  it('states the rules, then the tasks due with how long they have waited and their status to change', () => {
    const rules = { Applied: 3, Interview: 10 };
    render(
      <FollowUpsView
        followUps={followUpsDue(TASKS, rules, '2026-12-12')}
        rules={rules}
        columns={COLUMNS}
        colors={{}}
        today="2026-12-12"
        messages={fr}
      />,
    );
    expect(screen.getByText('« Applied » : relance au bout de 3 jours')).toBeTruthy();
    expect(screen.getByText('« Interview » : relance au bout de 10 jours')).toBeTruthy();
    const acme = screen.getByRole('listitem', { name: 'Acme' });
    expect(acme.textContent).toContain('3 jours en « Applied » · depuis le mercredi 9 décembre');
    expect(within(acme).getByRole('combobox', { name: 'Statut de Acme' })).toBeTruthy();
    expect(within(acme).getByText(/^3 jours/).parentElement?.tagName).toBe('DIV');
    expect(screen.queryByRole('listitem', { name: 'Globex' })).toBeNull();
  });

  it('cheers when nobody is due', () => {
    render(
      <FollowUpsView
        followUps={[]}
        rules={{ Applied: 3 }}
        columns={COLUMNS}
        colors={{}}
        today="2026-12-12"
        messages={en}
      />,
    );
    expect(screen.getByText('Nobody to chase today. Enjoy it.')).toBeTruthy();
  });
});
