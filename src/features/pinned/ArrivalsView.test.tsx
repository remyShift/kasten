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
  rawStatus: properties.status,
  properties,
  modified,
  href: `/notes/Jobs/${title}`,
});
const TASKS = [
  task('Acme', { status: 'Applied', location: 'Remote', link: 'https://example.com/acme', history: ['2026-12-08 Found', '2026-12-09 Applied'] }),
  task('Globex', { status: 'Found', location: 'Lyon', history: ['2026-12-10 Found'] }),
  task('Initech', { status: 'Found', location: 'Paris' }, '2025-12-08'),
];
const COLUMNS = ['Found', 'Applied', 'Rejected'];

function renderView(language: 'fr' | 'en' = 'fr') {
  render(
    <I18nProvider language={language}>
      <ArrivalsView tasks={TASKS} columns={COLUMNS} today="2026-12-12" />
    </I18nProvider>,
  );
}
const days = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
const titles = () => screen.getAllByRole('link', { name: /Acme|Globex|Initech/ }).map((l) => l.textContent);

describe('ArrivalsView', () => {
  it('lists the tasks under the day they arrived, newest first, the year given only when it is not this one', () => {
    renderView();
    expect(days()).toEqual(['jeudi 10 décembre · 1 arrivée', 'mardi 8 décembre · 1 arrivée', 'lundi 8 décembre 2025 · 1 arrivée']);
    expect(titles()).toEqual(['Globex', 'Acme', 'Initech']);
    const acme = screen.getByRole('listitem', { name: 'Acme' });
    expect(within(acme).getByRole('combobox', { name: 'Statut de Acme' })).toBeTruthy();
    expect(within(acme).getByRole('link', { name: 'https://example.com/acme' }).getAttribute('href')).toBe('https://example.com/acme');
    expect(acme.textContent).toContain('location : Remote');
    expect(within(screen.getByRole('listitem', { name: 'Initech' })).getByTitle(/hors de Kasten/)).toBeTruthy();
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
    expect([...value.querySelectorAll('option')].map((o) => o.textContent)).toEqual(['Toutes', 'Lyon', 'Paris', 'Remote']);
    await user.selectOptions(value, 'Paris');
    expect(titles()).toEqual(['Initech']);

    await user.selectOptions(value, 'Remote');
    expect(screen.queryAllByRole('listitem')).toEqual([]);
    expect(screen.getByText('Rien ne passe ces filtres. Desserre un peu.')).toBeTruthy();

    await user.selectOptions(screen.getByRole('combobox', { name: 'Propriété' }), 'link');
    expect((screen.getByRole('combobox', { name: 'Valeur' }) as HTMLSelectElement).value).toBe('');
    expect(titles()).toEqual(['Globex', 'Initech']);
  });

  it('speaks English when the interface does', () => {
    renderView('en');
    expect(days()[0]).toBe('Thursday, December 10 · 1 arrival');
    expect(screen.getByRole('combobox', { name: 'Status' })).toBeTruthy();
  });
});
