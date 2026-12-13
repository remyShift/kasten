// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { ProjectHeader } from './ProjectHeader';
import type { BoardView } from './projects-data';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));
afterEach(cleanup);

const board = (extra: Partial<BoardView> = {}): BoardView => ({
  name: 'Job search',
  folder: 'Projects/Job search',
  columns: [{ name: 'Found', cards: [] }],
  ownColumns: ['Found'],
  doneColumn: 'Found',
  columnsSetting: ['Found'],
  columnColors: {},
  colorsSetting: null,
  template: null,
  sharedTemplate: null,
  sharedTemplateSet: false,
  obsidianView: null,
  tasks: [],
  notes: [],
  ...extra,
});

describe('ProjectHeader', () => {
  it('links both views of the project, the current one marked', () => {
    render(<ProjectHeader messages={fr} board={board()} view="timeline" />);
    const views = screen.getByRole('navigation', { name: fr.projects.viewsLabel });
    expect(views.querySelector('[aria-current=page]')?.textContent).toBe(fr.projects.timelineView);
    expect(screen.getByRole('link', { name: fr.projects.boardView }).getAttribute('href')).toBe(
      '/projects/Job%20search',
    );
    expect(screen.getByRole('link', { name: fr.projects.timelineView }).getAttribute('href')).toBe(
      '/projects/Job%20search/timeline',
    );
  });

  it('offers to create a task template and the Obsidian view when the project has neither', () => {
    render(<ProjectHeader messages={fr} board={board()} view="board" />);
    expect(screen.getByText(fr.projects.noOwnTemplate)).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.projects.createTemplate })).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.projects.createObsidianView })).toBeTruthy();
  });

  it('says when no shared template is set, and links to the setting that picks one', () => {
    const { rerender } = render(<ProjectHeader messages={fr} board={board()} view="board" />);
    expect(screen.getByText(fr.projects.noSharedTemplate)).toBeTruthy();
    expect(screen.getByRole('link', { name: fr.projects.chooseSharedTemplate }).getAttribute('href')).toBe('/settings');
    const shared = { path: 'Templates/Shared.md', name: 'Shared', missing: false };
    rerender(
      <ProjectHeader messages={fr} board={board({ sharedTemplate: shared, sharedTemplateSet: true })} view="board" />,
    );
    expect(screen.queryByText(fr.projects.noSharedTemplate)).toBeNull();
    expect(screen.queryByRole('link', { name: fr.projects.chooseSharedTemplate })).toBeNull();
    // The config's template is the project's own: the board names it once, as the project's.
    const own = { path: 'Templates/Shared.md', name: 'Shared', missing: false };
    rerender(<ProjectHeader messages={fr} board={board({ template: own, sharedTemplateSet: true })} view="board" />);
    expect(screen.queryByText(fr.projects.noSharedTemplate)).toBeNull();
    expect(screen.queryByRole('link', { name: fr.projects.chooseSharedTemplate })).toBeNull();
  });

  it("names the shared template beside the project's own, and still offers to write one for a project without", () => {
    const shared = { path: 'Templates/Shared.md', name: 'Shared', missing: false };
    const { rerender } = render(<ProjectHeader messages={fr} board={board({ sharedTemplate: shared })} view="board" />);
    expect(screen.getByText(fr.projects.sharedTemplate('Shared'))).toBeTruthy();
    expect(screen.getByText(fr.projects.noOwnTemplate)).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.projects.createTemplate })).toBeTruthy();
    const own = { path: 'Templates/Offer.md', name: 'Offer', missing: false };
    rerender(
      <ProjectHeader
        messages={fr}
        board={board({ template: own, sharedTemplate: { ...shared, missing: true } })}
        view="board"
      />,
    );
    expect(screen.getByText(fr.projects.template('Offer'))).toBeTruthy();
    expect(screen.getByText(fr.projects.sharedTemplateMissing('Shared'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: fr.projects.createTemplate })).toBeNull();
  });

  it('names the template new tasks start from, says when it cannot be found, and opens the Obsidian view', () => {
    const view = {
      path: 'Projects/Job search/Job search.base',
      uri: 'obsidian://open?vault=v&file=Projects%2FJob%20search%2FJob%20search.base',
    };
    const { rerender } = render(
      <ProjectHeader
        messages={fr}
        board={board({ template: { path: 'Templates/Offer.md', name: 'Offer', missing: false }, obsidianView: view })}
        view="board"
      />,
    );
    expect(screen.getByText(fr.projects.template('Offer'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: fr.projects.createTemplate })).toBeNull();
    expect(screen.getByRole('link', { name: fr.projects.openObsidianView }).getAttribute('href')).toBe(view.uri);
    rerender(
      <ProjectHeader
        messages={fr}
        board={board({ template: { path: 'Gone.md', name: 'Gone', missing: true } })}
        view="board"
      />,
    );
    expect(screen.getByText(fr.projects.templateMissing('Gone'))).toBeTruthy();
    expect(screen.queryByRole('button', { name: fr.projects.createTemplate })).toBeNull();
  });

  it("lists the project's notes, each opening in the panel of the view it is listed on, the open one marked", () => {
    const notes = [
      { path: 'Projects/Job search/Job search.md', title: 'Job search', properties: {} },
      { path: 'Projects/Job search/Salary.md', title: 'Salary', properties: {} },
    ];
    render(
      <ProjectHeader messages={fr} board={board({ notes })} view="timeline" opened="Projects/Job search/Salary.md" />,
    );
    const menu = screen.getByRole('group', { name: fr.projects.notesLabel });
    expect(menu.querySelector('summary')?.textContent).toBe(fr.projects.notes(2));
    const links = Array.from(menu.querySelectorAll('a'));
    expect(links.map((link) => [link.textContent, link.getAttribute('href')])).toEqual([
      ['Job search', '/projects/Job%20search/timeline?peek=Projects%2FJob%20search%2FJob%20search.md'],
      ['Salary', '/projects/Job%20search/timeline?peek=Projects%2FJob%20search%2FSalary.md'],
    ]);
    expect(links[1].getAttribute('aria-current')).toBe('true');
  });

  it('says when the project has no note besides its tasks', () => {
    render(<ProjectHeader messages={fr} board={board()} view="board" />);
    const menu = screen.getByRole('group', { name: fr.projects.notesLabel });
    expect(menu.textContent).toContain(fr.projects.noNotes);
  });
});
