// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { Properties } from '@/vault-index/frontmatter';
import type { PinnedTask } from './pinned-data';
import { TaskLine } from './TaskLine';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(cleanup);

const task = (title: string, properties: Properties): PinnedTask => ({
  path: `Jobs/${title}.md`,
  title,
  status: String(properties.status),
  rawStatus: properties.status!,
  properties,
  modified: '2026-12-12',
  href: `/notes/Jobs/${title}`,
});
const ACME = task('Acme', {
  status: 'Applied',
  location: 'Remote',
  link: 'https://example.com/acme',
  history: ['2026-12-08 Found', '2026-12-09 Applied'],
});
const COLUMNS = ['Found', 'Applied', 'Rejected'];
const COLORS = { Found: 'var(--color-drawer-5)', Applied: 'var(--color-drawer-2)', Rejected: 'var(--color-alarm)' };

function renderLine(line: PinnedTask, language: 'fr' | 'en' = 'fr') {
  render(
    <I18nProvider language={language}>
      <ul>
        <TaskLine task={line} columns={COLUMNS} colors={COLORS} today="2026-12-12" />
      </ul>
    </I18nProvider>,
  );
  return screen.getByRole('listitem', { name: line.title });
}
const details = (line: HTMLElement) =>
  line.querySelector(`#${CSS.escape(toggleOf(line).getAttribute('aria-controls')!)}`)!;
const toggleOf = (line: HTMLElement) => within(line).getByRole('button', { name: /^Détails de|^Details for/ });

describe('TaskLine', () => {
  it('starts folded: its title, its web addresses and its status shown, its card out of reach', () => {
    const line = renderLine(ACME);
    expect(within(line).getByRole('link', { name: 'Acme' }).getAttribute('href')).toBe('/notes/Jobs/Acme');
    expect(within(line).getByRole('link', { name: 'link ↗' }).getAttribute('href')).toBe('https://example.com/acme');
    expect(within(line).getByRole('combobox', { name: 'Statut de Acme' })).toBeTruthy();
    expect(toggleOf(line).getAttribute('aria-expanded')).toBe('false');
    expect(details(line).hasAttribute('inert')).toBe(true);
    expect(line.hasAttribute('data-open')).toBe(false);
  });

  it('unfolds to a card of every property of its own and its history, and folds back', async () => {
    const line = renderLine(ACME);
    const user = userEvent.setup();
    await user.click(toggleOf(line));
    expect(toggleOf(line).getAttribute('aria-expanded')).toBe('true');
    expect(details(line).hasAttribute('inert')).toBe(false);
    expect(line.hasAttribute('data-open')).toBe(true);
    const texts = (role: string) =>
      within(line)
        .getAllByRole(role)
        .map((element) => element.textContent);
    expect(texts('term')).toEqual(['link', 'location']);
    expect(texts('definition')).toEqual(['https://example.com/acme', 'Remote']);
    expect(within(line).getByRole('link', { name: 'https://example.com/acme' })).toBeTruthy();
    expect(details(line).textContent).toContain('Found le 8 décembre · Applied le 9 décembre');
    // The status shows in the row already: the card does not stamp it again.
    expect(details(line).querySelector('[data-status]')).toBeNull();

    await user.click(toggleOf(line));
    expect(details(line).hasAttribute('inert')).toBe(true);
  });

  it('unfolds to its history alone when it has no property of its own', () => {
    const line = renderLine(task('Globex', { status: 'Found', history: ['2026-12-10 Found'] }));
    expect(details(line).textContent).toBe('Found le 10 décembre');
  });

  it('dates its history with the year when it is not the current one', () => {
    const line = renderLine(
      task('Initech', { status: 'Applied', history: ['2025-12-20 Found', '2026-01-05 Applied'] }),
    );
    expect(details(line).textContent).toBe('Found le 20 décembre 2025 · Applied le 5 janvier');
  });

  it('has nothing to unfold when the task holds neither a property of its own nor a history', () => {
    const line = renderLine(task('Hooli', { status: 'Found' }));
    expect(within(line).queryByRole('button')).toBeNull();
  });

  it('takes the colour of its status, the line colour for a status outside the columns', () => {
    expect(renderLine(ACME).style.getPropertyValue('--status')).toBe('var(--color-drawer-2)');
    cleanup();
    expect(renderLine(task('Hooli', { status: 'Ghosted' })).style.getPropertyValue('--status')).toBe(
      'var(--color-line)',
    );
    cleanup();
    expect(renderLine(task('Vandelay', { status: 'toString' })).style.getPropertyValue('--status')).toBe(
      'var(--color-line)',
    );
  });

  it('speaks English when the interface does', () => {
    const line = renderLine(ACME, 'en');
    expect(toggleOf(line).textContent).toBe('Details for Acme');
    expect(details(line).textContent).toContain('Found on December 8 · Applied on December 9');
  });
});
