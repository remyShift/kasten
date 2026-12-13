import { describe, expect, it } from 'vitest';
import { indexVault, TEMPLATES_FOLDER } from '@/testing/temp-vault';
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
    expect(projectsOverview(vault.db, vault.settings)).toEqual({
      root: 'Projects',
      createIn: 'Projects',
      projects: [
        { name: 'Jobs', folder: 'Projects/Jobs', href: '/projects/Jobs', tasks: 1, done: 0 },
        { name: 'Site', folder: 'Projects/Site', href: '/projects/Site', tasks: 3, done: 2 },
      ],
    });
  });

  it('has no projects folder in a vault that never had one, and says where it would go', async () => {
    const vault = await indexVault({ 'Inbox/Idea.md': 'x' }, { locale: 'fr' });
    expect(projectsOverview(vault.db, vault.settings)).toEqual({ root: null, createIn: 'Projets', projects: [] });
  });
});

/** A vault indexed with this config, as `boardView` takes it. */
async function indexed(files: Record<string, string>, config: Record<string, unknown> = {}) {
  const vault = await indexVault(files, config);
  return [vault.db, vault.settings] as const;
}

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
    const board = (await boardView(vault.db, vault.settings, 'Site'))!;
    expect(board.columns.map((column) => [column.name, column.cards.map((card) => card.title)])).toEqual([
      ['To do', ['Tests']],
      ['In progress', ['Ship']],
      ['Done', ['Docs']],
      ['Blocked', ['Odd']],
    ]);
    const odd = board.columns[3].cards[0];
    expect(odd).toMatchObject({
      path: 'Projects/Site/Odd.md',
      href: '/notes/Projects/Site/Odd',
      status: 'Blocked',
      rawStatus: ' Blocked ',
    });
  });

  it('reminds a sub-task of its parent, and shows a parent how far its sub-tasks are', async () => {
    const vault = await indexVault(files);
    const cards = Object.fromEntries(
      (await boardView(vault.db, vault.settings, 'Site'))!.columns
        .flatMap((column) => column.cards)
        .map((card) => [card.title, card]),
    );
    expect(cards.Docs.parent).toEqual({ path: 'Projects/Site/Ship.md', title: 'Ship' });
    expect(cards.Ship.parent).toBeNull();
    expect(cards.Ship.subtasks).toEqual({ done: 1, total: 2 });
    expect(cards.Docs.subtasks).toBeNull();
  });

  it("gives the board's own columns and the project note's setting, apart from the columns stray statuses opened", async () => {
    const vault = await indexVault(files);
    const board = (await boardView(vault.db, vault.settings, 'Site'))!;
    expect(board.ownColumns).toEqual(['To do', 'In progress', 'Done']);
    expect(board.columnsSetting).toBeNull();
    const jobs = await indexVault({
      'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Closed]\n---\n',
      'Projects/Jobs/A.md': task('Found'),
    });
    expect((await boardView(jobs.db, jobs.settings, 'Jobs'))!.columnsSetting).toEqual(['Found', 'Closed']);
  });

  it("gives each column the colour the project note picks for it, and the note's colours as written", async () => {
    const plain = await indexVault(files);
    const site = (await boardView(plain.db, plain.settings, 'Site'))!;
    expect(site.columnColors).toEqual({});
    expect(site.colorsSetting).toBeNull();
    const jobs = await indexVault({
      'Projects/Jobs/Jobs.md': '---\ncolumns: [Found, Closed]\ncolors:\n  - "Closed: green"\n  - "Lost: pink"\n---\n',
      'Projects/Jobs/A.md': task('Found'),
    });
    const board = (await boardView(jobs.db, jobs.settings, 'Jobs'))!;
    expect(board.columnColors).toEqual({ Closed: 'green' });
    expect(board.colorsSetting).toEqual(['Closed: green', 'Lost: pink']);
  });

  it('says which task template new tasks start from, and whether the project has its Obsidian view', async () => {
    const vault = await indexVault(files);
    const board = (await boardView(vault.db, vault.settings, 'Site'))!;
    expect(board.template).toEqual({ path: 'Templates/Task.md', name: 'Task', missing: false });
    expect(board.obsidianView).toEqual({
      path: 'Projects/Site/Site.base',
      uri: expect.stringMatching(/^obsidian:\/\/open\?vault=.*&file=Projects%2FSite%2FSite.base$/),
    });
    const bare = await indexVault({
      'Projects/App/A.md': task('To do'),
      'Projects/App/App.md': '---\ntemplate: "[[Gone]]"\n---\n',
    });
    const app = (await boardView(bare.db, bare.settings, 'App'))!;
    expect(app.template).toEqual({ path: 'Gone.md', name: 'Gone', missing: true });
    expect(app.obsidianView).toBeNull();
  });

  it("names the shared template apart from the project's own, which a project without one may still write", async () => {
    const shared = { ...files, 'Templates/Shared.md': '---\nstart:\n---\n' };
    const config = { projects: { template: 'Templates/Shared' } };
    const site = (await boardView(...(await indexed(shared, config)), 'Site'))!;
    expect(site.template).toEqual({ path: 'Templates/Task.md', name: 'Task', missing: false });
    expect(site.sharedTemplate).toEqual({ path: 'Templates/Shared.md', name: 'Shared', missing: false });
    const bare = { 'Projects/App/A.md': task('To do'), 'Templates/Shared.md': '---\nstart:\n---\n' };
    const app = (await boardView(...(await indexed(bare, config)), 'App'))!;
    expect(app.template).toBeNull();
    expect(app.sharedTemplate).toEqual({ path: 'Templates/Shared.md', name: 'Shared', missing: false });
    expect((await boardView(...(await indexed(files)), 'Site'))!.sharedTemplate).toBeNull();
  });

  it("says whether the config sets a shared template, even when it is the project's own one", async () => {
    const same = (await boardView(...(await indexed(files, { projects: { template: 'Templates/Task' } })), 'Site'))!;
    expect(same.sharedTemplate).toBeNull();
    expect(same.sharedTemplateSet).toBe(true);
    expect((await boardView(...(await indexed(files)), 'Site'))!.sharedTemplateSet).toBe(false);
  });

  it("lists the project's notes that are not tasks, the project note first", async () => {
    const vault = await indexVault({ ...files, 'Projects/Site/Hosting.md': 'Where it runs.' });
    const board = (await boardView(vault.db, vault.settings, 'Site'))!;
    expect(board.notes).toEqual([
      { path: 'Projects/Site/Site.md', title: 'Site', properties: { template: '[[Task]]' } },
      { path: 'Projects/Site/Hosting.md', title: 'Hosting', properties: {} },
    ]);
  });

  it('is null for a project that does not exist', async () => {
    const vault = await indexVault(files);
    expect(await boardView(vault.db, vault.settings, 'Nope')).toBeNull();
    expect(await boardView(vault.db, vault.settings, '../Projects')).toBeNull();
  });
});
