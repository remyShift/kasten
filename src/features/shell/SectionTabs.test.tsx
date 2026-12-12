// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionTabs } from './SectionTabs';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
afterEach(cleanup);

const PINNED = [
  { href: '/pinned/job-search', label: 'Job search' },
  { href: '/pinned/reading', label: 'Reading' },
];
const tabs = () => screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('aria-current')]);

describe('SectionTabs', () => {
  it('shows only the sections when nothing is pinned', () => {
    render(<SectionTabs pinned={[]} />);
    expect(tabs().map(([label]) => label)).toEqual([
      'Le bureau',
      'Le tiroir',
      'Le liège',
      'Les projets',
      "L'archiviste",
      'Les registres',
    ]);
  });

  it('adds a tab for each pinned project after the sections, and marks the one open', () => {
    pathname = '/pinned/job-search';
    render(<SectionTabs pinned={PINNED} />);
    expect(tabs().slice(6)).toEqual([
      ['Job search', 'page'],
      ['Reading', null],
    ]);
    expect(tabs()[0]).toEqual(['Le bureau', null]);
    expect(screen.getByRole('link', { name: 'Job search' }).getAttribute('href')).toBe('/pinned/job-search');
  });

  it('marks a pinned tab whose address has accents, encoded or not', () => {
    pathname = '/pinned/lectures-à-faire';
    render(<SectionTabs pinned={[{ href: '/pinned/lectures-%C3%A0-faire', label: 'Lectures à faire' }]} />);
    expect(screen.getByRole('link', { name: 'Lectures à faire' }).getAttribute('aria-current')).toBe('page');
  });
});
