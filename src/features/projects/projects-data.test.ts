import { describe, expect, it } from 'vitest';
import { indexVault, TEMPLATES_FOLDER } from '@/testing/temp-vault';
import { siteVault } from '@/authoring/site-vault';
import { projectsSourceOf as sourceOf } from '@/testing/projects-source';
import { boardView, projectsOverview } from './projects-data';

const task = (status: string, extra = '') => `---\nstatus: ${status}\n${extra}---\n`;

describe('the projects overview', () => {
  it('lists each project with its tasks and how many are done', async () => {
    const vault = await indexVault({
      'Projects/Site/Site.md': '',
      'Projects/Site/A.md': task('To do'),
      'Projects/Site/B.md': task('Done'),
      'Projects/Site/C.md': task('Done'),
      'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Closed]\n---\n',
      'Projects/Jobs/Acme.md': task('Found'),
    });
    expect(await projectsOverview(sourceOf(vault))).toEqual({
      root: 'Projects',
      createIn: 'Projects',
      notes: [],
      projects: [
        { name: 'Jobs', folder: 'Projects/Jobs', tasks: 1, done: 0 },
        { name: 'Site', folder: 'Projects/Site', tasks: 3, done: 2 },
      ],
    });
  });

  it('has no projects folder in a vault that never had one, and says where it would go', async () => {
    const vault = await indexVault({ 'Inbox/Idea.md': 'x' }, { locale: 'fr' });
    expect(await projectsOverview(sourceOf(vault))).toEqual({
      root: null,
      createIn: 'Projets',
      notes: [],
      projects: [],
    });
  });

  it('lists the notes at the root of the projects folder apart, the general template marked (ADR 0022)', async () => {
    const files = {
      'Projects/Site/A.md': task('To do'),
      'Projects/Ideas.md': 'Some day.',
      'Projects/Task template.md': '---\nstatus:\n---\n',
    };
    const vault = await indexVault(files);
    expect((await projectsOverview(sourceOf(vault))).notes).toEqual([
      { path: 'Projects/Ideas.md', title: 'Ideas', generalTemplate: false },
      {
        path: 'Projects/Task template.md',
        title: 'Task template',
        generalTemplate: true,
      },
    ]);
    const named = await indexVault(files, { projects: { template: 'Ideas' } });
    expect((await projectsOverview(sourceOf(named))).notes.map((note) => [note.title, note.generalTemplate])).toEqual([
      ['Ideas', true],
      ['Task template', false],
    ]);
  });
});

describe('a board', () => {
  const files = {
    ...TEMPLATES_FOLDER,
    'Templates/Task.md': '---\nstatus:\n---\n',
    'Projects/Site/Site.md': '---\ntemplate: "[[Task]]"\n---\n',
    'Projects/Site/Ship.md': task('In progress'),
    'Projects/Site/Docs.md': task('Done', 'parent: "[[Ship]]"\n'),
    'Projects/Site/Tests.md': task('To do', 'parent: "[[Ship]]"\n'),
    'Projects/Site/Odd.md': task('" Blocked "'),
    'Projects/Site/Site.base': 'views: []\n',
  };

  it('puts each card in the column of its status, with the status as written for the next change', async () => {
    const vault = await indexVault(files);
    const board = (await boardView(sourceOf(vault), 'Site'))!;
    expect(board.columns.map((column) => [column.name, column.cards.map((card) => card.title)])).toEqual([
      ['To do', ['Tests']],
      ['In progress', ['Ship']],
      ['Done', ['Docs']],
      ['Blocked', ['Odd']],
    ]);
    const odd = board.columns[3]?.cards[0];
    expect(odd).toMatchObject({
      path: 'Projects/Site/Odd.md',
      status: 'Blocked',
      rawStatus: ' Blocked ',
    });
  });

  it('reminds a sub-task of its parent, and shows a parent how far its sub-tasks are', async () => {
    const vault = await indexVault(files);
    const cards = Object.fromEntries(
      (await boardView(sourceOf(vault), 'Site'))!.columns
        .flatMap((column) => column.cards)
        .map((card) => [card.title, card]),
    );
    expect(cards.Docs?.parent).toEqual({ path: 'Projects/Site/Ship.md', title: 'Ship' });
    expect(cards.Ship?.parent).toBeNull();
    expect(cards.Ship?.subtasks).toEqual({ done: 1, total: 2 });
    expect(cards.Docs?.subtasks).toBeNull();
  });

  it("gives the board's own columns and the project note's setting, apart from the columns stray statuses opened", async () => {
    const vault = await indexVault(files);
    const board = (await boardView(sourceOf(vault), 'Site'))!;
    expect(board.ownColumns).toEqual(['To do', 'In progress', 'Done']);
    expect(board.columnsSetting).toBeNull();
    const jobs = await indexVault({
      'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Closed]\n---\n',
      'Projects/Jobs/A.md': task('Found'),
    });
    expect((await boardView(sourceOf(jobs), 'Jobs'))!.columnsSetting).toEqual(['Found', 'Closed']);
  });

  it('says what a board wider than ten columns leaves out', async () => {
    const names = Array.from({ length: 11 }, (_, at) => `C${at + 1}`);
    const vault = await indexVault({
      'Projects/Site/Site.md': `---\ncolumns: [${names.join(', ')}]\n---\n`,
      'Projects/Site/A.md': task('C11'),
    });
    const board = (await boardView(sourceOf(vault), 'Site'))!;
    expect(board.columns.map((column) => column.name)).toEqual(names.slice(0, 10));
    expect(board.hidden).toEqual({ columns: 1, tasks: 1 });
    // The editor lists every column the note names, so the extra ones can be removed there.
    expect(board.ownColumns).toEqual(names);
    // The timeline draws only the tasks the board shows.
    expect(board.tasks).toEqual([]);
  });

  it("gives each column the colour the project note picks for it, and the note's colours as written", async () => {
    const plain = await indexVault(files);
    const site = (await boardView(sourceOf(plain), 'Site'))!;
    expect(site.columnColors).toEqual({});
    expect(site.colorsSetting).toBeNull();
    const jobs = await indexVault({
      'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Closed]\ncolors:\n  - "Closed: green"\n  - "Lost: pink"\n---\n',
      'Projects/Jobs/A.md': task('Found'),
    });
    const board = (await boardView(sourceOf(jobs), 'Jobs'))!;
    expect(board.columnColors).toEqual({ Closed: 'green' });
    expect(board.colorsSetting).toEqual(['Closed: green', 'Lost: pink']);
  });

  it('says which task templates new tasks start from, and whether the project has its Obsidian view', async () => {
    const vault = await indexVault(files);
    const board = (await boardView(sourceOf(vault), 'Site'))!;
    expect(board.templates).toEqual({
      mode: 'merged',
      own: {
        path: 'Templates/Task.md',
        name: 'Task',
        missing: false,
      },
      general: null,
      generalSet: false,
      generalDefault: { path: 'Projects/Task template.md', name: 'Task template', folder: 'Projects' },
    });
    expect(board.obsidianView).toBe('Projects/Site/Site.base');
    const bare = await indexVault({
      'Projects/App/A.md': task('To do'),
      'Projects/App/App.md': '---\ntemplate: "[[Gone]]"\n---\n',
    });
    const app = (await boardView(sourceOf(bare), 'App'))!;
    expect(app.templates.own).toMatchObject({ path: 'Gone.md', name: 'Gone', missing: true });
    expect(app.obsidianView).toBeNull();
  });

  it('reads the templates and finds the Obsidian view through what its caller gives, never on the disk itself', async () => {
    const vault = await indexVault({ 'Projects/Site/Site.md': '---\ntemplate: "[[Elsewhere]]"\n---\n' });
    const given = { ...siteVault(vault.vaultDir), readNote: async () => '---\nstatus:\n---\n' };
    const asked: string[] = [];
    const hasFile = (path: string) => asked.push(path) > 0;
    const board = (await boardView({ ...sourceOf(vault, given), hasFile }, 'Site'))!;
    expect(board.templates.own).toMatchObject({ name: 'Elsewhere', missing: false });
    expect(board.obsidianView).toBe('Projects/Site/Site.base');
    expect(asked).toEqual(['Projects/Site/Site.base']);
  });

  it("names the general template apart from the project's own, the config's or the default note, and the mode", async () => {
    const shared = { ...files, 'Templates/Shared.md': '---\nstart:\n---\n' };
    const config = { projects: { template: 'Templates/Shared', templateMode: 'single' } };
    const site = (await boardView(sourceOf(await indexVault(shared, config)), 'Site'))!;
    expect(site.templates).toMatchObject({
      mode: 'single',
      own: { path: 'Templates/Task.md' },
      general: { path: 'Templates/Shared.md', name: 'Shared', missing: false },
      generalSet: true,
    });
    const byDefault = { ...files, 'Projects/Task template.md': '---\nstart:\n---\n' };
    expect((await boardView(sourceOf(await indexVault(byDefault)), 'Site'))!.templates).toMatchObject({
      general: { path: 'Projects/Task template.md', name: 'Task template', missing: false },
      generalSet: false,
    });
    const gone = { projects: { template: 'Templates/Gone' } };
    expect((await boardView(sourceOf(await indexVault(files, gone)), 'Site'))!.templates.general).toMatchObject({
      name: 'Gone',
      missing: true,
    });
  });

  it("lists the project's notes that are not tasks, the project note first", async () => {
    const vault = await indexVault({ ...files, 'Projects/Site/Hosting.md': 'Where it runs.' });
    const board = (await boardView(sourceOf(vault), 'Site'))!;
    expect(board.notes).toEqual([
      { path: 'Projects/Site/Site.md', title: 'Site', properties: { template: '[[Task]]' } },
      { path: 'Projects/Site/Hosting.md', title: 'Hosting', properties: {} },
    ]);
  });

  it('is null for a project that does not exist', async () => {
    const vault = await indexVault(files);
    expect(await boardView(sourceOf(vault), 'Nope')).toBeNull();
    expect(await boardView(sourceOf(vault), '../Projects')).toBeNull();
  });
});
