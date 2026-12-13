// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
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
  templates: {
    mode: 'merged',
    general: null,
    generalSet: false,
    generalDefault: { path: 'Projects/Modèle de tâche.md', name: 'Modèle de tâche', folder: 'Projects' },
    own: null,
  },
  obsidianView: null,
  hidden: { columns: 0, tasks: 0 },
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

  it('offers to create the Obsidian view when the project has none, and opens it when it has one', () => {
    const view = {
      path: 'Projects/Job search/Job search.base',
      uri: 'obsidian://open?vault=v&file=Projects%2FJob%20search%2FJob%20search.base',
    };
    const { rerender } = render(<ProjectHeader messages={fr} board={board()} view="board" />);
    expect(screen.getByRole('button', { name: fr.projects.createObsidianView })).toBeTruthy();
    rerender(<ProjectHeader messages={fr} board={board({ obsidianView: view })} view="board" />);
    expect(screen.getByRole('link', { name: fr.projects.openObsidianView }).getAttribute('href')).toBe(view.uri);
  });
});

describe('a board wider than ten columns', () => {
  it('says how many columns and tasks stay out of sight, and nothing when all are shown', () => {
    const { rerender } = render(<ProjectHeader messages={fr} board={board()} view="board" />);
    expect(screen.queryByRole('status')).toBeNull();
    rerender(<ProjectHeader messages={fr} board={board({ hidden: { columns: 3, tasks: 2 } })} view="board" />);
    expect(screen.getByRole('status').textContent).toBe(fr.projects.hiddenColumns(10, 3, 2));
  });
});

const general = { path: 'Projects/Plan.md', name: 'Plan', missing: false, uri: 'obsidian://open?vault=v&file=Plan' };
const own = { path: 'Templates/Offer.md', name: 'Offer', missing: false, uri: 'obsidian://open?vault=v&file=Offer' };
const withTemplates = (templates: Partial<BoardView['templates']>) =>
  board({ templates: { ...board().templates, ...templates } });
const templatesBlock = () => screen.getByRole('region', { name: fr.projects.templatesTitle });

describe('the template block of the board', () => {
  it('says a new task starts from nothing but its status, and offers both templates, the general one by its default place', () => {
    render(<ProjectHeader messages={fr} board={board()} view="board" />);
    const block = templatesBlock();
    expect(block.textContent).toContain(fr.projects.noTemplateUsed);
    expect(
      within(block).getByRole('button', { name: fr.projects.createGeneralTemplate('Modèle de tâche', 'Projects') }),
    ).toBeTruthy();
    expect(within(block).getByRole('link', { name: fr.projects.chooseGeneralTemplate }).getAttribute('href')).toBe(
      '/settings',
    );
    expect(within(block).getByRole('button', { name: fr.projects.createOwnTemplate })).toBeTruthy();
    expect(block.textContent).toContain(fr.projects.templateModes.merged);
    expect(within(block).getByRole('link', { name: fr.projects.changeTemplateMode }).getAttribute('href')).toBe(
      '/settings',
    );
  });

  it('names both templates, each opening in Obsidian, and says they are merged', () => {
    render(<ProjectHeader messages={fr} board={withTemplates({ general, generalSet: true, own })} view="board" />);
    const block = templatesBlock();
    expect(within(block).getByRole('link', { name: 'Plan' }).getAttribute('href')).toBe(general.uri);
    expect(within(block).getByRole('link', { name: 'Offer' }).getAttribute('href')).toBe(own.uri);
    expect(block.textContent).toContain(fr.projects.templatesMerged);
    expect(within(block).queryByRole('button')).toBeNull();
  });

  it('names one template once when the project links to the general one', () => {
    render(
      <ProjectHeader messages={fr} board={withTemplates({ general, generalSet: true, own: general })} view="board" />,
    );
    const block = templatesBlock();
    expect(within(block).getAllByRole('link', { name: 'Plan' })).toHaveLength(1);
    expect(block.textContent).toContain(fr.projects.templateUsed);
    expect(within(block).queryByRole('button')).toBeNull();
  });

  it('uses the general template alone in single mode, offers no template of the project, and says a linked one is left out', () => {
    const { rerender } = render(
      <ProjectHeader messages={fr} board={withTemplates({ mode: 'single', general, own })} view="board" />,
    );
    const block = templatesBlock();
    expect(within(block).queryByRole('link', { name: 'Offer' })).toBeNull();
    expect(block.textContent).toContain(fr.projects.ownIgnored('Offer'));
    expect(block.textContent).toContain(fr.projects.templateUsed);
    expect(block.textContent).toContain(fr.projects.templateModes.single);
    rerender(<ProjectHeader messages={fr} board={withTemplates({ mode: 'single' })} view="board" />);
    expect(within(templatesBlock()).queryByRole('button', { name: fr.projects.createOwnTemplate })).toBeNull();
    expect(templatesBlock().textContent).not.toContain(fr.projects.ownSlot);
  });

  it('says which template cannot be found, and where to fix it', () => {
    render(
      <ProjectHeader
        messages={fr}
        board={withTemplates({
          general: { ...general, missing: true },
          generalSet: true,
          own: { ...own, missing: true },
        })}
        view="board"
      />,
    );
    const block = templatesBlock();
    expect(block.textContent).toContain(fr.projects.templateNotFound('Plan'));
    expect(block.textContent).toContain(fr.projects.templateNotFound('Offer'));
    expect(within(block).getByRole('link', { name: fr.projects.fixGeneralTemplate }).getAttribute('href')).toBe(
      '/settings',
    );
    expect(block.textContent).toContain(fr.projects.fixOwnTemplate);
    expect(within(block).queryByRole('button')).toBeNull();
  });
});

describe('ProjectHeader notes', () => {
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
    expect(links[1]?.getAttribute('aria-current')).toBe('true');
  });

  it('says when the project has no note besides its tasks', () => {
    render(<ProjectHeader messages={fr} board={board()} view="board" />);
    const menu = screen.getByRole('group', { name: fr.projects.notesLabel });
    expect(menu.textContent).toContain(fr.projects.noNotes);
  });
});
