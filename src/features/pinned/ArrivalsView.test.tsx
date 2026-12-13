// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import { ArrivalsView } from './ArrivalsView';
import type { PinnedTask } from './pinned-data';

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
  task('Acme', {
    status: 'Applied',
    location: 'Remote',
    link: 'https://example.com/acme',
    history: ['2026-12-08 Found', '2026-12-09 Applied'],
  }),
  task('Globex', { status: 'Found', location: 'Lyon', history: ['2026-12-10 Found'] }),
  task('Initech', { status: 'Found', location: 'Paris' }, '2025-12-08'),
];
const COLUMNS = ['Found', 'Applied', 'Rejected'];

function renderView(language: 'fr' | 'en' = 'fr') {
  render(
    <I18nProvider language={language}>
      <ArrivalsView tasks={TASKS} columns={COLUMNS} colors={{}} today="2026-12-12" />
    </I18nProvider>,
  );
}
const days = () => screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent);
const titles = () => screen.getAllByRole('link', { name: /Acme|Globex|Initech/ }).map((link) => link.textContent);

describe('ArrivalsView', () => {
  it('lists the tasks under the day they arrived, newest first, the year given only when it is not this one', () => {
    renderView();
    expect(days()).toEqual([
      'jeudi 10 décembre · 1 arrivée',
      'mardi 8 décembre · 1 arrivée',
      'lundi 8 décembre 2025 · 1 arrivée',
    ]);
    expect(titles()).toEqual(['Globex', 'Acme', 'Initech']);
    const acme = screen.getByRole('listitem', { name: 'Acme' });
    expect(within(acme).getByRole('combobox', { name: 'Statut de Acme' })).toBeTruthy();
    expect(within(acme).getByRole('link', { name: 'link ↗' }).getAttribute('href')).toBe('https://example.com/acme');
    expect(within(acme).getByRole('button', { name: 'Détails de Acme' })).toBeTruthy();
    expect(
      within(screen.getByRole('listitem', { name: 'Initech' })).getByTitle(
        'arrivée datée par la dernière modification de la fiche, faute d’historique',
      ),
    ).toBeTruthy();
    expect(within(screen.getByRole('listitem', { name: 'Acme' })).queryByTitle(/modification/)).toBeNull();
  });

  it('filters by status, then by the value of a property chosen among the tasks', async () => {
    renderView();
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Statut' }), 'Found');
    expect(titles()).toEqual(['Globex', 'Initech']);
    expect(screen.getByText('2 sur 3')).toBeTruthy();

    expect(screen.queryByRole('combobox', { name: 'Valeur' })).toBeNull();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Propriété' }), 'location');
    const value = screen.getByRole('combobox', { name: 'Valeur' });
    expect([...value.querySelectorAll('option')].map((option) => option.textContent)).toEqual([
      'Toutes',
      'Lyon',
      'Paris',
      'Remote',
    ]);
    await user.selectOptions(value, 'Paris');
    expect(titles()).toEqual(['Initech']);

    await user.selectOptions(value, 'Remote');
    expect(screen.queryAllByRole('listitem')).toEqual([]);
    expect(screen.getByText('Rien ne passe ces filtres. Desserre un peu.')).toBeTruthy();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Propriété' }), 'link');
    expect((screen.getByRole('combobox', { name: 'Valeur' }) as HTMLSelectElement).value).toBe('');
    expect(titles()).toEqual(['Globex', 'Initech']);
  });

  it('drops a filter the refreshed data no longer offers, rather than hide every task', async () => {
    const ghosted = [
      task('Acme', { status: 'Ghosted', location: 'Remote', history: ['2026-12-08 Ghosted'] }),
      task('Globex', { status: 'Found', location: 'Lyon' }),
    ];
    const { rerender } = render(
      <I18nProvider language="fr">
        <ArrivalsView tasks={ghosted} columns={['Found', 'Rejected', 'Ghosted']} colors={{}} today="2026-12-12" />
      </I18nProvider>,
    );
    const user = userEvent.setup();
    await user.selectOptions(screen.getByRole('combobox', { name: 'Statut' }), 'Ghosted');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Propriété' }), 'location');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Valeur' }), 'Remote');
    expect(titles()).toEqual(['Acme']);

    // Acme moved to Rejected and lost its location: the page refreshes with data that has neither.
    const refreshed = [
      task('Acme', { status: 'Rejected', history: ['2026-12-08 Ghosted', '2026-12-12 Rejected'] }),
      task('Globex', { status: 'Found', location: 'Lyon' }),
    ];
    rerender(
      <I18nProvider language="fr">
        <ArrivalsView tasks={refreshed} columns={['Found', 'Rejected']} colors={{}} today="2026-12-12" />
      </I18nProvider>,
    );
    expect((screen.getByRole('combobox', { name: 'Statut' }) as HTMLSelectElement).value).toBe('');
    expect(titles()).toEqual(['Globex', 'Acme']);
    expect(screen.getByText('2 tâches')).toBeTruthy();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Propriété' }), 'location');
    rerender(
      <I18nProvider language="fr">
        <ArrivalsView
          tasks={[task('Globex', { status: 'Found' })]}
          columns={['Found', 'Rejected']}
          colors={{}}
          today="2026-12-12"
        />
      </I18nProvider>,
    );
    expect((screen.getByRole('combobox', { name: 'Propriété' }) as HTMLSelectElement).value).toBe('');
    expect(screen.queryByRole('combobox', { name: 'Valeur' })).toBeNull();
  });

  it('speaks English when the interface does', () => {
    renderView('en');
    expect(days()[0]).toBe('Thursday, December 10 · 1 arrival');
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeTruthy();
  });
});
