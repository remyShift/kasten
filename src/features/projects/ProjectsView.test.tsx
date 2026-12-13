// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr } from '@/shared/i18n/fr';
import { ProjectsView } from './ProjectsView';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));
afterEach(cleanup);

describe('ProjectsView', () => {
  it('invites a vault without a projects folder to create its first project, naming the folder it will make', () => {
    render(<ProjectsView messages={fr} overview={{ root: null, createIn: 'Projets', projects: [], notes: [] }} />);
    expect(screen.getByRole('heading', { level: 2, name: fr.projects.inviteTitle })).toBeTruthy();
    expect(screen.getByText(fr.projects.inviteBody('Projets'))).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.projects.createProject })).toBeTruthy();
  });

  it('lists the projects, each linking to its board with its progress', () => {
    render(
      <ProjectsView
        messages={en}
        overview={{
          root: 'Projects',
          createIn: 'Projects',
          projects: [
            { name: 'Jobs', folder: 'Projects/Jobs', href: '/projects/Jobs', tasks: 3, done: 0 },
            { name: 'Website', folder: 'Projects/Website', href: '/projects/Website', tasks: 3, done: 1 },
          ],
          notes: [],
        }}
      />,
    );
    const website = screen.getByRole('link', { name: /^Website/ });
    expect(website.getAttribute('href')).toBe('/projects/Website');
    expect(within(website).getByText(en.projects.tasks(3))).toBeTruthy();
    expect(within(website).getByLabelText(en.projects.progressLabel(1, 3))).toBeTruthy();
    expect(screen.queryByText(en.projects.inviteTitle)).toBeNull();
  });

  it('says a projects folder is still empty, and offers to create a project in it', () => {
    render(
      <ProjectsView
        messages={fr}
        overview={{ root: 'Work/Projets', createIn: 'Work/Projets', projects: [], notes: [] }}
      />,
    );
    expect(screen.getByText(fr.projects.noProjects('Work/Projets'))).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.projects.createProject })).toBeTruthy();
  });

  it('shows the notes at the root of the projects folder apart from the projects, each linking to its note, the general template stamped', () => {
    render(
      <ProjectsView
        messages={fr}
        overview={{
          root: 'Projets',
          createIn: 'Projets',
          projects: [{ name: 'Site', folder: 'Projets/Site', href: '/projects/Site', tasks: 1, done: 0 }],
          notes: [
            { path: 'Projets/Idées.md', title: 'Idées', href: '/notes/Projets/Id%C3%A9es', generalTemplate: false },
            { path: 'Projets/Plan.md', title: 'Plan', href: '/notes/Projets/Plan', generalTemplate: true },
          ],
        }}
      />,
    );
    const loose = screen.getByRole('region', { name: fr.projects.rootNotesTitle });
    const links = within(loose).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/notes/Projets/Id%C3%A9es',
      '/notes/Projets/Plan',
    ]);
    expect(within(links[1]!).getByText(fr.projects.generalTemplateStamp)).toBeTruthy();
    expect(within(links[0]!).queryByText(fr.projects.generalTemplateStamp)).toBeNull();
    expect(within(loose).queryByRole('link', { name: /^Site/ })).toBeNull();
  });

  it('shows no such section when the projects folder holds only projects', () => {
    render(<ProjectsView messages={fr} overview={{ root: 'Projets', createIn: 'Projets', projects: [], notes: [] }} />);
    expect(screen.queryByRole('region', { name: fr.projects.rootNotesTitle })).toBeNull();
  });
});
