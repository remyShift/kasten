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
  rawStatus: properties.status,
  properties,
  modified: '2026-12-12',
  href: `/notes/Jobs/${title}`,
});
const ACME = task('Acme', {
  status: 'Applied',
  location: 'Remote',
  link: 'https://example.com/acme',
  history: ['2026-12-09 Applied'],
});
const COLUMNS = ['Found', 'Applied', 'Rejected'];

function renderLine(line: PinnedTask, language: 'fr' | 'en' = 'fr') {
  render(
    <I18nProvider language={language}>
      <ul>
        <TaskLine task={line} columns={COLUMNS} />
      </ul>
    </I18nProvider>,
  );
  return screen.getByRole('listitem', { name: line.title });
}

describe('TaskLine', () => {
  it('starts folded: its title, its web addresses and its status, not its other properties', () => {
    const line = renderLine(ACME);
    expect(within(line).getByRole('link', { name: 'Acme' }).getAttribute('href')).toBe('/notes/Jobs/Acme');
    expect(within(line).getByRole('link', { name: 'link ↗' }).getAttribute('href')).toBe('https://example.com/acme');
    expect(within(line).getByRole('combobox', { name: 'Statut de Acme' })).toBeTruthy();
    expect(line.textContent).not.toContain('Remote');
    expect(within(line).getByRole('button', { name: 'Détails de Acme' }).getAttribute('aria-expanded')).toBe('false');
  });

  it('unfolds to every property of its own, and folds back', async () => {
    const line = renderLine(ACME);
    const user = userEvent.setup();
    const toggle = within(line).getByRole('button', { name: 'Détails de Acme' });
    await user.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const texts = (role: string) =>
      within(line)
        .getAllByRole(role)
        .map((element) => element.textContent);
    expect(texts('term')).toEqual(['link', 'location']);
    expect(texts('definition')).toEqual(['https://example.com/acme', 'Remote']);
    expect(within(line).getByRole('link', { name: 'https://example.com/acme' })).toBeTruthy();
    expect(line.textContent).not.toContain('2026-12-09');

    await user.click(toggle);
    expect(line.textContent).not.toContain('Remote');
  });

  it('has nothing to unfold when the task holds no property of its own', () => {
    const line = renderLine(task('Globex', { status: 'Found' }));
    expect(within(line).queryByRole('button')).toBeNull();
  });

  it('edges the card in the colour of its status, taken from the status position', () => {
    expect(renderLine(ACME).style.borderLeftColor).toBe('var(--color-drawer-2)');
    cleanup();
    expect(renderLine(task('Hooli', { status: 'Ghosted', location: 'Paris' })).style.borderLeftColor).toBe(
      'var(--color-line)',
    );
  });

  it('speaks English when the interface does', () => {
    const line = renderLine(ACME, 'en');
    expect(within(line).getByRole('button', { name: 'Details for Acme' })).toBeTruthy();
  });
});
