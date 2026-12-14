import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import {
  defaultColumns,
  findProjectsFolder,
  folderBoard,
  listProjects,
  projectBoard,
  projectsFolderName,
  rootNotes,
} from './projects';

const task = (status: string, extra = '') => `---\nstatus: ${status}\n${extra}---\nBody`;

describe('finding the projects folder', () => {
  it('finds a folder named projects or projets at any depth, whatever its case', async () => {
    const en = await indexVault({ 'Work/Projects/Site/Plan.md': task('Todo') });
    expect(findProjectsFolder(en.db, en.settings)).toBe('Work/Projects');
    const fr = await indexVault({ 'Notes/projets/Site/Plan.md': task('Todo') });
    expect(findProjectsFolder(fr.db, fr.settings)).toBe('Notes/projets');
  });

  it('prefers the shallowest one when there are several', async () => {
    const vault = await indexVault({ 'A/B/Projects/X/t.md': task('Todo'), 'Projets/Y/t.md': task('Todo') });
    expect(findProjectsFolder(vault.db, vault.settings)).toBe('Projets');
  });

  it('takes the folder the config names over any detected one', async () => {
    const vault = await indexVault(
      { 'Projects/X/t.md': task('Todo'), 'Work/Boards/Y/t.md': task('Todo') },
      { projects: { folder: '/Work/Boards/' } },
    );
    expect(findProjectsFolder(vault.db, vault.settings)).toBe('Work/Boards');
  });

  it('reads the folder the config names as written, case included, as the write guard does', async () => {
    const vault = await indexVault(
      { 'Projects/Site/Site.md': 'the project note', 'Projects/Site/Plan.md': task('Todo') },
      { projects: { folder: 'projects' } },
    );
    expect(listProjects(vault.db, vault.settings)).toEqual([]);
    expect(projectBoard(vault.db, vault.settings, 'projects/Site')).toBeNull();
  });

  it('finds none when the vault has no such folder', async () => {
    const vault = await indexVault({ 'Inbox/Idea.md': 'x', 'Projected/X/t.md': 'x' });
    expect(findProjectsFolder(vault.db, vault.settings)).toBeNull();
  });

  it('names a folder to create in the language of the vault', () => {
    expect(projectsFolderName('fr')).toBe('Projets');
    expect(projectsFolderName('fr-CA')).toBe('Projets');
    expect(projectsFolderName('en')).toBe('Projects');
    expect(projectsFolderName('de')).toBe('Projects');
  });
});

describe('listing projects', () => {
  it('makes each subfolder a project, with its folder note and its task count, and ignores loose notes', async () => {
    const vault = await indexVault({
      'Projects/Ideas.md': 'loose note, not a project',
      'Projects/Site/Site.md': 'the project note',
      'Projects/Site/Roadmap.md': 'a doc, not a task',
      'Projects/Site/Plan.md': task('Todo'),
      'Projects/Site/tasks/Ship.md': task('Done'),
      'Projects/App/Login.md': task('Todo'),
    });
    expect(listProjects(vault.db, vault.settings)).toEqual([
      { name: 'App', folder: 'Projects/App', note: null, tasks: 1 },
      { name: 'Site', folder: 'Projects/Site', note: 'Projects/Site/Site.md', tasks: 2 },
    ]);
  });

  it('lists nothing without a projects folder', async () => {
    const vault = await indexVault({ 'Inbox/Idea.md': 'x' });
    expect(listProjects(vault.db, vault.settings)).toEqual([]);
    expect(rootNotes(vault.db, vault.settings)).toEqual([]);
  });
});

describe('the notes at the root of the projects folder', () => {
  it('are the loose notes beside the projects, by title, none of the projects own', async () => {
    const vault = await indexVault({
      'Projects/Template.md': '---\nstatus:\n---\n',
      'Projects/ideas.md': 'loose',
      'Projects/Site/Plan.md': task('Todo'),
      'Projects Archive/Old.md': 'not in the projects folder',
    });
    expect(rootNotes(vault.db, vault.settings)).toEqual([
      { path: 'Projects/ideas.md', title: 'ideas' },
      { path: 'Projects/Template.md', title: 'Template' },
    ]);
  });
});

describe('a project board', () => {
  it('keeps the notes with a status as tasks, with their properties', async () => {
    const vault = await indexVault({
      'Projects/Site/Roadmap.md': 'a doc',
      'Projects/Site/Plan.md': task('Todo', 'priority: high\nsize: 3\n'),
    });
    const board = projectBoard(vault.db, vault.settings, 'Projects/Site');
    expect(board?.tasks).toEqual([
      {
        path: 'Projects/Site/Plan.md',
        title: 'Plan',
        status: 'Todo',
        rawStatus: 'Todo',
        properties: { status: 'Todo', priority: 'high', size: 3 },
        parent: null,
        subtasks: [],
      },
    ]);
  });

  it('orders the tasks by title whatever its case, then by path, in the order a moved card takes on the board', async () => {
    const vault = await indexVault({
      'Projects/Site/Zeta.md': task('Todo'),
      'Projects/Site/b/Plan.md': task('Todo'),
      'Projects/Site/alpha.md': task('Done'),
      'Projects/Site/a/Plan.md': task('Done'),
      'Projects/Site/Mid.md': task('Todo'),
    });
    const board = projectBoard(vault.db, vault.settings, 'Projects/Site');
    expect(board?.tasks.map((found) => found.path)).toEqual([
      'Projects/Site/alpha.md',
      'Projects/Site/Mid.md',
      'Projects/Site/a/Plan.md',
      'Projects/Site/b/Plan.md',
      'Projects/Site/Zeta.md',
    ]);
  });

  it('lists the notes that are not tasks, the project note first, then by title at any depth', async () => {
    const vault = await indexVault({
      'Projects/Site/Site.md': '---\nstatus: Active\ncolumns: [Todo, Done]\n---\nWhat the site is for.',
      'Projects/Site/Roadmap.md': '---\nowner: me\n---\nThe plan.',
      'Projects/Site/docs/Architecture.md': 'Layers.',
      'Projects/Site/Plan.md': task('Todo'),
      'Projects/Site/Empty status.md': '---\nstatus:\n---\n',
    });
    const board = projectBoard(vault.db, vault.settings, 'Projects/Site');
    expect(board?.notes).toEqual([
      { path: 'Projects/Site/Site.md', title: 'Site', properties: { status: 'Active', columns: ['Todo', 'Done'] } },
      { path: 'Projects/Site/docs/Architecture.md', title: 'Architecture', properties: {} },
      { path: 'Projects/Site/Empty status.md', title: 'Empty status', properties: {} },
      { path: 'Projects/Site/Roadmap.md', title: 'Roadmap', properties: { owner: 'me' } },
    ]);
  });

  it('is null for a folder that is not a project', async () => {
    const vault = await indexVault({ 'Projects/Site/Plan.md': task('Todo'), 'Inbox/Idea.md': 'x' });
    expect(projectBoard(vault.db, vault.settings, 'Inbox')).toBeNull();
    expect(projectBoard(vault.db, vault.settings, 'Projects')).toBeNull();
    expect(projectBoard(vault.db, vault.settings, 'Projects/Nope')).toBeNull();
  });

  it('links a sub-task to its parent through the parent property, both ways', async () => {
    const vault = await indexVault({
      'Projects/Site/Ship v1.md': task('In progress'),
      'Projects/Site/Write docs.md': task('Todo', 'parent: "[[Ship v1]]"\n'),
      'Projects/Site/Fix CI.md': task('Done', 'parent: "[[Projects/Site/Ship v1|the release]]"\n'),
      'Projects/Site/Orphan.md': task('Todo', 'parent: "[[Nowhere]]"\n'),
    });
    const tasks = Object.fromEntries(
      projectBoard(vault.db, vault.settings, 'Projects/Site')!.tasks.map((projectTask) => [
        projectTask.title,
        projectTask,
      ]),
    );
    expect(tasks['Write docs']?.parent).toBe('Projects/Site/Ship v1.md');
    expect(tasks['Fix CI']?.parent).toBe('Projects/Site/Ship v1.md');
    expect(tasks['Orphan']?.parent).toBeNull();
    expect(tasks['Ship v1']?.subtasks).toEqual(['Projects/Site/Fix CI.md', 'Projects/Site/Write docs.md']);
  });

  it('breaks a loop of parents rather than hide the tasks in it', async () => {
    const vault = await indexVault({
      'Projects/Site/A.md': task('Todo', 'parent: "[[B]]"\n'),
      'Projects/Site/B.md': task('Todo', 'parent: "[[A]]"\n'),
    });
    const tasks = projectBoard(vault.db, vault.settings, 'Projects/Site')!.tasks;
    expect(tasks.some((task) => task.parent === null)).toBe(true);
    for (const child of tasks)
      if (child.parent) expect(tasks.find((parent) => parent.path === child.parent)?.subtasks).toContain(child.path);
  });

  describe('columns', () => {
    it('defaults to three columns in the language of the vault', async () => {
      expect(defaultColumns('en')).toEqual(['To do', 'In progress', 'Done']);
      expect(defaultColumns('fr')).toEqual(['À faire', 'En cours', 'Fait']);
      const vault = await indexVault({ 'Projets/Site/Plan.md': task('À faire') }, { locale: 'fr' });
      expect(projectBoard(vault.db, vault.settings, 'Projets/Site')?.columns).toEqual(['À faire', 'En cours', 'Fait']);
    });

    it('takes the columns of the config over the defaults', async () => {
      const vault = await indexVault(
        { 'Projects/Site/Plan.md': task('Backlog') },
        { projects: { columns: ['Backlog', 'Doing', 'Shipped'] } },
      );
      expect(projectBoard(vault.db, vault.settings, 'Projects/Site')?.columns).toEqual(['Backlog', 'Doing', 'Shipped']);
    });

    it("never adds a project's own statuses to the config's columns", async () => {
      const vault = await indexVault(
        { 'Projects/A/t.md': task('Blocked'), 'Projects/B/t.md': task('Doing') },
        { projects: { columns: ['Doing'] } },
      );
      projectBoard(vault.db, vault.settings, 'Projects/A');
      expect(projectBoard(vault.db, vault.settings, 'Projects/B')?.columns).toEqual(['Doing']);
    });

    it("takes the columns of the project note over the config's", async () => {
      const vault = await indexVault(
        {
          'Projects/Jobs/Jobs.md': '---\ncolumns:\n  - Found\n  - Applied\n  - Interview\n---\n',
          'Projects/Jobs/Acme.md': task('Applied'),
        },
        { projects: { columns: ['Backlog', 'Doing'] } },
      );
      expect(projectBoard(vault.db, vault.settings, 'Projects/Jobs')?.columns).toEqual([
        'Found',
        'Applied',
        'Interview',
      ]);
    });

    it('opens a column for a status no column names, so no task goes missing', async () => {
      const vault = await indexVault({
        'Projects/Site/A.md': task('Blocked'),
        'Projects/Site/B.md': task('To do'),
        'Projects/Site/C.md': task('Waiting'),
      });
      expect(projectBoard(vault.db, vault.settings, 'Projects/Site')?.columns).toEqual([
        'To do',
        'In progress',
        'Done',
        'Blocked',
        'Waiting',
      ]);
    });
    it('keeps a column named twice once, where it first appears', async () => {
      const vault = await indexVault({
        'Projects/Site/Site.md': '---\ncolumns: [To do, Doing, To do]\n---\n',
        'Projects/Site/A.md': task('To do'),
      });
      const board = projectBoard(vault.db, vault.settings, 'Projects/Site');
      expect(board?.columns).toEqual(['To do', 'Doing']);
      expect(board?.doneColumn).toBe('Doing');
      const configured = await indexVault(
        { 'Projects/App/A.md': task('A') },
        { projects: { columns: ['A', 'B', 'A'] } },
      );
      expect(projectBoard(configured.db, configured.settings, 'Projects/App')?.columns).toEqual(['A', 'B']);
    });

    it('shows ten columns at most, the last one shown counting as done, and says how much it leaves out', async () => {
      const names = Array.from({ length: 12 }, (_, at) => `C${at + 1}`);
      const vault = await indexVault({
        'Projects/Site/Site.md': `---\ncolumns: [${names.join(', ')}]\n---\n`,
        'Projects/Site/A.md': task('C1'),
        'Projects/Site/B.md': task('C11'),
        'Projects/Site/C.md': task('C12'),
        'Projects/Site/D.md': task('Blocked'),
      });
      const board = projectBoard(vault.db, vault.settings, 'Projects/Site');
      expect(board?.columns).toEqual(names.slice(0, 10));
      expect(board?.doneColumn).toBe('C10');
      expect(board?.hidden).toEqual({ columns: 3, tasks: 3 });
      expect(board?.tasks).toHaveLength(4);
      expect(board?.ownColumns).toEqual(names);
    });

    it('opens columns for stray statuses only up to ten', async () => {
      const vault = await indexVault(
        { 'Projects/Site/A.md': task('Blocked'), 'Projects/Site/B.md': task('Waiting') },
        { projects: { columns: Array.from({ length: 9 }, (_, at) => `C${at + 1}`) } },
      );
      const board = projectBoard(vault.db, vault.settings, 'Projects/Site');
      expect(board?.columns).toHaveLength(10);
      expect(board?.columns.at(-1)).toBe('Blocked');
      expect(board?.hidden).toEqual({ columns: 1, tasks: 1 });
    });

    it('leaves nothing out of a board that fits', async () => {
      const vault = await indexVault({ 'Projects/Site/A.md': task('Blocked') });
      expect(projectBoard(vault.db, vault.settings, 'Projects/Site')?.hidden).toEqual({ columns: 0, tasks: 0 });
    });

    it("counts a task as done in the last of the board's own columns, not in one a stray status opened", async () => {
      const vault = await indexVault({
        'Projects/Site/A.md': task('Blocked'),
        'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Applied, Closed]\n---\n',
        'Projects/Jobs/B.md': task('Found'),
      });
      expect(projectBoard(vault.db, vault.settings, 'Projects/Site')?.doneColumn).toBe('Done');
      expect(projectBoard(vault.db, vault.settings, 'Projects/Jobs')?.doneColumn).toBe('Closed');
    });
  });

  it("gives the project note's own properties, as raw as the index keeps them, none without a project note", async () => {
    const vault = await indexVault({
      'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Applied]\ntemplate: "[[Offer]]"\n---\n',
      'Projects/Jobs/B.md': task('Found'),
      'Projects/Site/A.md': task('Todo'),
    });
    expect(projectBoard(vault.db, vault.settings, 'Projects/Jobs')?.properties).toEqual({
      columns: ['Found', 'Applied'],
      template: '[[Offer]]',
    });
    expect(projectBoard(vault.db, vault.settings, 'Projects/Site')?.properties).toEqual({});
  });
});

describe('any folder read as a project (ADR 0012)', () => {
  it('reads a folder outside the projects folder as a project: its note, its tasks at any depth, its columns', async () => {
    const vault = await indexVault({
      'Projects/Site/Plan.md': task('Todo'),
      'Routines/Offers/Offers.md': '---\ncolumns:\n  - Found\n  - Applied\n---\nThe offers.',
      'Routines/Offers/Acme.md': task('Found', 'company: Acme\n'),
      'Routines/Offers/2026/Globex.md': task('Applied'),
      'Routines/Offers/Readme.md': 'a doc, not a task',
    });
    const board = folderBoard(vault.db, vault.settings, 'Routines/Offers');
    expect(board?.project).toEqual({
      name: 'Offers',
      folder: 'Routines/Offers',
      note: 'Routines/Offers/Offers.md',
      tasks: 2,
    });
    expect(board?.columns).toEqual(['Found', 'Applied']);
    expect(board?.tasks.map((task) => [task.path, task.status])).toEqual([
      ['Routines/Offers/Acme.md', 'Found'],
      ['Routines/Offers/2026/Globex.md', 'Applied'],
    ]);
  });

  it('gives a project of the projects folder the same board as the projects page', async () => {
    const vault = await indexVault({
      'Projects/Site/Site.md': 'the project note',
      'Projects/Site/Ship.md': task('In progress'),
      'Projects/Site/Docs.md': task('To do', 'parent: "[[Ship]]"\n'),
    });
    expect(folderBoard(vault.db, vault.settings, 'Projects/Site')).toEqual(
      projectBoard(vault.db, vault.settings, 'Projects/Site'),
    );
  });

  it('reads the folder as the config writes it, case included, as shelves do', async () => {
    const vault = await indexVault({
      'Routines/Offers/Offers.md': 'the project note',
      'Routines/Offers/2026/Globex.md': task('Found'),
    });
    expect(folderBoard(vault.db, vault.settings, 'routines/offers')).toBeNull();
    expect(folderBoard(vault.db, vault.settings, 'Routines/Offers')?.tasks).toHaveLength(1);
  });

  it('is null for a folder that holds no note, even one whose name starts the same', async () => {
    const vault = await indexVault({ 'Routines/Offers 2/Acme.md': task('Found'), 'Inbox/Idea.md': 'x' });
    expect(folderBoard(vault.db, vault.settings, 'Routines/Offers')).toBeNull();
    expect(folderBoard(vault.db, vault.settings, 'Nowhere')).toBeNull();
  });

  it('is an empty board for a folder of notes without a status', async () => {
    const vault = await indexVault({ 'Reading/Reading.md': 'the list', 'Reading/Notes.md': 'x' });
    expect(folderBoard(vault.db, vault.settings, 'Reading')).toMatchObject({
      project: { tasks: 0 },
      tasks: [],
      columns: ['To do', 'In progress', 'Done'],
    });
  });
});
