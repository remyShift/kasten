// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SectionTabs } from './SectionTabs';

let pathname = '/';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
afterEach(cleanup);

const PINNED = [
  { id: 'pinned:Jobs', href: '/pinned/job-search', label: 'Job search' },
  { id: 'pinned:Reading', href: '/pinned/reading', label: 'Reading' },
];
const NO_LAYOUT = { order: [], hidden: [] };
const tabs = () => screen.getAllByRole('link').map((link) => [link.textContent, link.getAttribute('aria-current')]);

describe('SectionTabs', () => {
  it('shows only the sections when nothing is pinned', () => {
    render(<SectionTabs pinned={[]} layout={NO_LAYOUT} />);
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
    render(<SectionTabs pinned={PINNED} layout={NO_LAYOUT} />);
    expect(tabs().slice(6)).toEqual([
      ['Job search', 'page'],
      ['Reading', null],
    ]);
    expect(tabs()[0]).toEqual(['Le bureau', null]);
    expect(screen.getByRole('link', { name: 'Job search' }).getAttribute('href')).toBe('/pinned/job-search');
  });

  it('marks a pinned tab whose address has accents, encoded or not', () => {
    pathname = '/pinned/lectures-à-faire';
    render(
      <SectionTabs
        pinned={[{ id: 'pinned:Lectures', href: '/pinned/lectures-%C3%A0-faire', label: 'Lectures à faire' }]}
        layout={NO_LAYOUT}
      />,
    );
    expect(screen.getByRole('link', { name: 'Lectures à faire' }).getAttribute('aria-current')).toBe('page');
  });

  it('follows the order the config gives, the tabs it does not name after, and leaves the hidden ones out (ADR 0032)', () => {
    pathname = '/';
    const layout = {
      order: ['pinned:Reading', 'projects', 'gone', 'desk'],
      hidden: ['desk', 'pinned:Jobs', 'corkboard'],
    };
    render(<SectionTabs pinned={PINNED} layout={layout} />);
    expect(tabs()).toEqual([
      ['Reading', null],
      ['Les projets', null],
      ['Le tiroir', null],
      ["L'archiviste", null],
      ['Les registres', null],
    ]);
  });

  it('marks the open tab wherever the order puts it', () => {
    pathname = '/projects/Website';
    render(<SectionTabs pinned={[]} layout={{ order: ['registers', 'projects'], hidden: [] }} />);
    expect(tabs().slice(0, 2)).toEqual([
      ['Les registres', null],
      ['Les projets', 'page'],
    ]);
  });
});
