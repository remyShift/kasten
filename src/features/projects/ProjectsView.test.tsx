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
    render(<ProjectsView messages={fr} overview={{ root: null, createIn: 'Projets', projects: [] }} />);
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
    render(<ProjectsView messages={fr} overview={{ root: 'Work/Projets', createIn: 'Work/Projets', projects: [] }} />);
    expect(screen.getByText(fr.projects.noProjects('Work/Projets'))).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.projects.createProject })).toBeTruthy();
  });
});
