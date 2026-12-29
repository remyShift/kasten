import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempVault } from '@/testing/temp-vault';
import { readProperties } from '@/vault-index/frontmatter';
import { PropertyConflictError, UnreadablePropertiesError } from './properties';
import {
  createGeneralTemplate,
  createProject,
  createTask,
  createTaskTemplate,
  GeneralTemplateSetError,
  ProjectExistsError,
  resolveTaskTemplates,
  updateProjectNote,
  writeObsidianView,
  type ProjectAuthoring,
  type ProjectAuthoringSettings,
  type ProjectRef,
} from './projects';
import { siteVault } from './site-vault';
import { InvalidNotePathError, NoteExistsError } from './vault-access';

const now = new Date(2026, 11, 12, 9, 30);
let vault: string;
let settings: ProjectAuthoringSettings;
let authoring: ProjectAuthoring;

const read = (path: string) => readFileSync(join(vault, path), 'utf8');
const site = (properties: ProjectRef['properties'] = {}, notes = ['Projects/Site/Plan.md']): ProjectRef => ({
  name: 'Site',
  folder: 'Projects/Site',
  root: 'Projects',
  properties,
  notes,
});

beforeEach(() => {
  vault = tempVault({
    'Projects/Site/Plan.md': '---\nstatus: To do\n---\n',
    'Models/Offer.md': '---\nstatus: Draft\ncompany:\nreceived: "{{date}}"\n---\n# {{title}}\n',
  });
  settings = {
    locale: 'en',
    templateFormats: { dateFormat: 'DD-MM-YYYY', timeFormat: 'HH:mm' },
    templatesFolder: null,
    projects: {
      folder: null,
      columns: null,
      template: null,
      templateMode: 'merged',
      timeline: { start: 'start', end: 'due' },
      tasksFolder: 'Tasks',
      pinned: [],
    },
  };
  authoring = { vault: siteVault(vault), settings };
});

describe('creating a project', () => {
  it('creates its folder, an empty project note and its Bases file, with the default columns', async () => {
    expect(await createProject(authoring, 'Projects', 'New site')).toEqual({
      name: 'New site',
      folder: 'Projects/New site',
      note: 'Projects/New site/New site.md',
      view: 'Projects/New site/New site.base',
    });
    expect(read('Projects/New site/New site.md')).toBe('');
    expect(read('Projects/New site/New site.base')).toContain(
      'groupOrder:\n      - "To do"\n      - "In progress"\n      - "Done"\n',
    );
    expect(read('Projects/New site/New site.base')).toContain('file.inFolder("Projects/New site")');
  });

  it("creates the projects folder too, and takes the config's columns", async () => {
    settings.projects.columns = ['Backlog', 'Shipped'];
    await createProject(authoring, 'Projets', 'Jardin');
    expect(read('Projets/Jardin/Jardin.base')).toContain('groupOrder:\n      - "Backlog"\n      - "Shipped"\n');
  });

  it('cleans the name as a note title is cleaned', async () => {
    expect((await createProject(authoring, 'Projects', '  Q4: launch / v2?  ')).folder).toBe('Projects/Q4 launch v2');
  });

  it('refuses a name already taken in the projects folder, whatever its case, and changes nothing', async () => {
    await expect(createProject(authoring, 'Projects', 'site')).rejects.toBeInstanceOf(ProjectExistsError);
    expect(readdirSync(join(vault, 'Projects', 'Site'))).toEqual(['Plan.md']);
  });

  it('refuses a name that leaves nothing usable', async () => {
    await expect(createProject(authoring, 'Projects', ' ?/: ')).rejects.toBeInstanceOf(InvalidNotePathError);
  });
});

describe("a project's Obsidian view", () => {
  it('is written next to the project note with the columns given, never over an existing one', async () => {
    expect(await writeObsidianView(authoring, site(), ['To do', 'Blocked'])).toBe('Projects/Site/Site.base');
    expect(read('Projects/Site/Site.base')).toContain('groupOrder:\n      - "To do"\n      - "Blocked"\n');
    expect(read('Projects/Site/Site.base')).toContain('file.path != "Projects/Site/Site.md"');
    await expect(writeObsidianView(authoring, site(), ['Other'])).rejects.toBeInstanceOf(NoteExistsError);
    expect(read('Projects/Site/Site.base')).toContain('"Blocked"');
  });
});

describe("a project note's settings", () => {
  it('changes the properties of an existing project note, checked against what the user saw', async () => {
    tempVault({ 'Projects/Site/Site.md': '---\ncolumns: [A, B]\n---\nAbout the site.\n' }, vault);
    await updateProjectNote(authoring, site(), { set: { columns: ['A', 'B', 'C'] }, expect: { columns: ['A', 'B'] } });
    expect(read('Projects/Site/Site.md')).toBe('---\ncolumns:\n  - A\n  - B\n  - C\n---\nAbout the site.\n');
    await expect(
      updateProjectNote(authoring, site(), { set: { columns: ['X'] }, expect: { columns: ['A', 'B'] } }),
    ).rejects.toBeInstanceOf(PropertyConflictError);
  });

  it('writes the colours with the columns, removes them when none is left, and refuses colours changed meanwhile', async () => {
    tempVault({ 'Projects/Site/Site.md': '---\ncolumns: [A, B]\n---\n' }, vault);
    await updateProjectNote(authoring, site(), {
      set: { columns: ['B', 'A'], colors: ['A: green'] },
      expect: { columns: ['A', 'B'], colors: null },
    });
    expect(read('Projects/Site/Site.md')).toBe('---\ncolumns:\n  - B\n  - A\ncolors:\n  - "A: green"\n---\n');
    await expect(
      updateProjectNote(authoring, site(), {
        set: { columns: ['B', 'A'], colors: ['A: red'] },
        expect: { columns: ['B', 'A'], colors: ['A: blue'] },
      }),
    ).rejects.toBeInstanceOf(PropertyConflictError);
    await updateProjectNote(authoring, site(), {
      set: { columns: ['B', 'A'], colors: null },
      expect: { columns: ['B', 'A'], colors: ['A: green'] },
    });
    expect(read('Projects/Site/Site.md')).toBe('---\ncolumns:\n  - B\n  - A\n---\n');
  });

  it('creates the project note when there is none yet', async () => {
    await updateProjectNote(authoring, site(), { set: { columns: ['A', 'B'] }, expect: { columns: null } });
    expect(read('Projects/Site/Site.md')).toBe('---\ncolumns:\n  - A\n  - B\n---\n');
  });

  it('never creates a project note for a change made against values the note was supposed to have', async () => {
    await expect(
      updateProjectNote(authoring, site(), { set: { columns: ['A'] }, expect: { columns: ['X'] } }),
    ).rejects.toBeInstanceOf(PropertyConflictError);
    expect(existsSync(join(vault, 'Projects/Site/Site.md'))).toBe(false);
  });
});

const own = async (project: ProjectRef) => (await resolveTaskTemplates(authoring, project)).own;

describe('the task template', () => {
  it("is the one the project note links to, and the config's general one, which may be the same note", async () => {
    expect(await own(site({ template: '[[Models/Offer]]' }))).toEqual({
      path: 'Models/Offer.md',
      content: expect.stringContaining('status: Draft'),
    });
    settings.projects.template = 'Models/Offer';
    expect(await resolveTaskTemplates(authoring, site())).toEqual({
      mode: 'merged',
      own: null,
      general: { path: 'Models/Offer.md', content: expect.any(String) },
      generalDefault: 'Projects/Task template.md',
    });
    expect(await resolveTaskTemplates(authoring, site({ template: '[[Models/Offer]]' }))).toMatchObject({
      own: { path: 'Models/Offer.md' },
      general: { path: 'Models/Offer.md' },
    });
    settings.projects.template = null;
    expect(await resolveTaskTemplates(authoring, site())).toMatchObject({ own: null, general: null });
  });

  it('is by default the note named after the task template, in the language of the vault, at the root of the projects folder (ADR 0022)', async () => {
    expect((await resolveTaskTemplates(authoring, site())).general).toBeNull();
    tempVault({ 'Projects/Task template.md': '---\nstatus:\nstart:\n---\n' }, vault);
    expect((await resolveTaskTemplates(authoring, site())).general).toEqual({
      path: 'Projects/Task template.md',
      content: expect.stringContaining('start:'),
    });
    settings.locale = 'fr-FR';
    expect(await resolveTaskTemplates(authoring, site())).toMatchObject({
      general: null,
      generalDefault: 'Projects/Modèle de tâche.md',
    });
    settings.locale = 'en';
    settings.projects.template = 'Models/Gone';
    expect((await resolveTaskTemplates(authoring, site())).general).toEqual({ path: 'Models/Gone.md', content: null });
  });

  it('is the note at the vault path the config names, one of that name elsewhere only when none is there', async () => {
    tempVault({ 'Task.md': 'root', 'Models/Task.md': 'models', 'Projects/Task.md': 'projects' }, vault);
    settings.templatesFolder = 'Models';
    const findNote = () => 'Models/Task.md';
    settings.projects.template = 'Task';
    expect((await resolveTaskTemplates(authoring, { ...site(), findNote })).general).toEqual({
      path: 'Task.md',
      content: 'root',
    });
    settings.projects.template = 'Offer.md';
    expect((await resolveTaskTemplates(authoring, site())).general).toEqual({
      path: 'Models/Offer.md',
      content: expect.stringContaining('status: Draft'),
    });
  });

  it("still names the project's own template in single mode, which only tells a new task not to use it", async () => {
    settings.projects.templateMode = 'single';
    expect(await resolveTaskTemplates(authoring, site({ template: '[[Models/Offer]]' }))).toMatchObject({
      mode: 'single',
      own: { path: 'Models/Offer.md' },
    });
  });

  it("finds a link by name in Obsidian's templates folder, the projects folder or the project, or through the vault's own links", async () => {
    tempVault(
      { 'Projects/Shared.md': 'shared', 'Projects/Site/Local.md': 'local', 'Meta/Deep/Elsewhere.md': 'elsewhere' },
      vault,
    );
    settings.templatesFolder = 'Models';
    expect((await own(site({ template: '[[Offer|the offer]]' })))?.path).toBe('Models/Offer.md');
    expect((await own(site({ template: '[[Shared]]' })))?.path).toBe('Projects/Shared.md');
    expect((await own(site({ template: 'Local' })))?.path).toBe('Projects/Site/Local.md');
    const findNote = (target: string) => (target === 'Elsewhere' ? 'Meta/Deep/Elsewhere.md' : null);
    expect((await own({ ...site({ template: '[[Elsewhere]]' }), findNote }))?.path).toBe('Meta/Deep/Elsewhere.md');
  });

  it('reads the link however Obsidian wrote it: in a list property, or unquoted, which YAML reads as a list in a list', async () => {
    expect((await own(site({ template: ['[[Models/Offer]]'] })))?.path).toBe('Models/Offer.md');
    expect((await own(site({ template: [['Models/Offer']] })))?.path).toBe('Models/Offer.md');
  });

  it('is missing, never absent, when the project note names one it cannot make sense of', async () => {
    expect(await own(site({ template: 42 }))).toEqual({ path: '42.md', content: null });
  });

  it('is none for an empty list property, which a new template then fills', async () => {
    expect(await own(site({ template: [] }))).toBeNull();
    tempVault({ 'Projects/Site/Site.md': '---\ntemplate: []\n---\n' }, vault);
    expect(await createTaskTemplate(authoring, site({ template: [] }))).toBe('Projects/Task template - Site.md');
    expect(readProperties(read('Projects/Site/Site.md'))).toEqual({ template: '[[Projects/Task template - Site]]' });
  });

  it('is named but missing when the note it names cannot be read', async () => {
    expect(await own(site({ template: '[[Nowhere]]' }))).toEqual({
      path: 'Nowhere.md',
      content: null,
    });
  });

  it("is written into Obsidian's templates folder and linked from the project note", async () => {
    settings.templatesFolder = 'Models';
    expect(await createTaskTemplate(authoring, site())).toBe('Models/Task template - Site.md');
    expect(read('Models/Task template - Site.md')).toBe('---\nstatus:\ncreated: "{{date}}"\nstart:\ndue:\n---\n');
    expect(readProperties(read('Projects/Site/Site.md'))).toEqual({ template: '[[Models/Task template - Site]]' });
  });

  it('is written at the root of the projects folder without a templates folder, named in the language of the vault, with its date properties', async () => {
    settings.locale = 'fr';
    settings.projects.timeline = { start: 'début', end: 'échéance' };
    expect(await createTaskTemplate(authoring, site())).toBe('Projects/Modèle de tâche - Site.md');
    expect(read('Projects/Modèle de tâche - Site.md')).toBe(
      '---\nstatus:\ncreated: "{{date}}"\ndébut:\néchéance:\n---\n',
    );
  });

  it('holds `created` once when the timeline reads it, so a task can start from it', async () => {
    settings.projects.timeline = { start: 'created', end: 'due' };
    const template = await createTaskTemplate(authoring, site());
    expect(read(template)).toBe('---\nstatus:\ncreated: "{{date}}"\ndue:\n---\n');
    const project = site({ template: `[[${template}]]` });
    const task = await createTask(authoring, project, { title: 'Ship', status: 'To do', createdAt: now });
    expect(readProperties(read(task))).toMatchObject({ status: 'To do', created: '12-12-2026' });
  });

  it('writes nothing when the project note got a template in Obsidian since the board was read', async () => {
    tempVault({ 'Projects/Site/Site.md': '---\ntemplate: "[[Mine]]"\n---\n' }, vault);
    await expect(createTaskTemplate(authoring, site())).rejects.toBeInstanceOf(PropertyConflictError);
    expect(existsSync(join(vault, 'Projects/Task template - Site.md'))).toBe(false);
  });

  it('links nothing when its name is taken', async () => {
    tempVault({ 'Projects/Task template - Site.md': 'someone else' }, vault);
    await expect(createTaskTemplate(authoring, site())).rejects.toBeInstanceOf(NoteExistsError);
    expect(existsSync(join(vault, 'Projects/Site/Site.md'))).toBe(false);
    expect(read('Projects/Task template - Site.md')).toBe('someone else');
  });

  it('is not written when the project already has one', async () => {
    await expect(createTaskTemplate(authoring, site({ template: '[[Models/Offer]]' }))).rejects.toBeInstanceOf(
      PropertyConflictError,
    );
    expect(existsSync(join(vault, 'Projects/Task template - Site.md'))).toBe(false);
  });
});

describe('the general template', () => {
  it('is written at its default place, named in the language of the vault, with the properties of a task template', async () => {
    settings.locale = 'fr';
    expect(await createGeneralTemplate(authoring, 'Projects')).toBe('Projects/Modèle de tâche.md');
    expect(read('Projects/Modèle de tâche.md')).toBe('---\nstatus:\ncreated: "{{date}}"\nstart:\ndue:\n---\n');
  });

  it.each([
    ['created', { start: 'created', end: 'due' }, 'status:\ncreated: "{{date}}"\ndue:'],
    ['created, as the end', { start: 'start', end: 'created' }, 'status:\ncreated: "{{date}}"\nstart:'],
    ['status', { start: 'status', end: 'due' }, 'status:\ncreated: "{{date}}"\ndue:'],
    ['one property for both dates', { start: 'day', end: 'day' }, 'status:\ncreated: "{{date}}"\nday:'],
  ])('holds each property once when the timeline reads %s, so a task can start from it', async (_, timeline, body) => {
    settings.projects.timeline = timeline;
    expect(read(await createGeneralTemplate(authoring, 'Projects'))).toBe(`---\n${body}\n---\n`);
    const task = await createTask(authoring, site(), { title: 'Ship', status: 'To do', createdAt: now });
    expect(readProperties(read(task))).toMatchObject({ status: 'To do', created: '12-12-2026' });
  });

  it.each([
    ['Created', 'status:\nCreated: "{{date}}"\ndue:'],
    ['Status', 'status:\ncreated: "{{date}}"\ndue:'],
  ])(
    'holds one property when the timeline reads %s, whose name differs only by case (ADR 0014)',
    async (start, body) => {
      settings.projects.timeline = { start, end: 'due' };
      expect(read(await createGeneralTemplate(authoring, 'Projects'))).toBe(`---\n${body}\n---\n`);
    },
  );

  it('is never written over a note, nor when the config names one', async () => {
    tempVault({ 'Projects/Task template.md': 'mine' }, vault);
    await expect(createGeneralTemplate(authoring, 'Projects')).rejects.toBeInstanceOf(NoteExistsError);
    expect(read('Projects/Task template.md')).toBe('mine');
    settings.projects.template = 'Models/Offer';
    await expect(createGeneralTemplate(authoring, 'Elsewhere')).rejects.toBeInstanceOf(GeneralTemplateSetError);
    expect(existsSync(join(vault, 'Elsewhere'))).toBe(false);
  });
});

describe('creating a task', () => {
  it('fills the template, sets the status of the column it was created in and dates it in its history', async () => {
    const path = await createTask(authoring, site({ template: '[[Models/Offer]]' }), {
      title: 'Acme: frontend',
      status: 'Found',
      createdAt: now,
    });
    expect(path).toBe('Projects/Site/Tasks/Acme frontend.md');
    expect(read(path)).toBe(
      '---\nstatus: Found\ncompany:\nreceived: "12-12-2026"\nhistory:\n  - 2026-12-12 Found\n---\n# Acme frontend\n',
    );
  });

  it("completes the project's template with the general one, the project keeping its values and body (ADR 0014)", async () => {
    tempVault(
      { 'Models/Base.md': '---\nstatus:\ncompany: Initech\nstart:\ndue:\ntags:\n  - task\n---\n## Notes\n' },
      vault,
    );
    settings.projects.template = 'Models/Base';
    const path = await createTask(authoring, site({ template: '[[Models/Offer]]' }), {
      title: 'Acme: frontend',
      status: 'Found',
      createdAt: now,
    });
    expect(read(path)).toBe(
      '---\nstatus: Found\ncompany: Initech\nreceived: "12-12-2026"\nstart:\ndue:\ntags:\n  - task\nhistory:\n  - 2026-12-12 Found\n---\n# Acme frontend\n',
    );
  });

  it('uses a template once when the project links to the general one', async () => {
    settings.projects.template = 'Models/Offer';
    const path = await createTask(authoring, site({ template: '[[Models/Offer]]' }), {
      title: 'Job',
      status: 'To do',
      createdAt: now,
    });
    expect(read(path)).toBe(
      '---\nstatus: To do\ncompany:\nreceived: "12-12-2026"\nhistory:\n  - 2026-12-12 To do\n---\n# Job\n',
    );
    settings.projects.templateMode = 'single';
    expect(
      read(
        await createTask(authoring, site({ template: '[[Models/Offer]]' }), {
          title: 'Two',
          status: 'To do',
          createdAt: now,
        }),
      ),
    ).toContain('company:');
  });

  it("starts from the general template alone in single mode, the project's own left out (ADR 0022)", async () => {
    tempVault({ 'Projects/Task template.md': '---\nstatus:\nstart:\n---\n## Plan\n' }, vault);
    settings.projects.templateMode = 'single';
    const path = await createTask(authoring, site({ template: '[[Models/Offer]]' }), {
      title: 'Ship',
      status: 'To do',
      createdAt: now,
    });
    expect(read(path)).toBe('---\nstatus: To do\nstart:\nhistory:\n  - 2026-12-12 To do\n---\n## Plan\n');
  });

  it("refuses the general template when its properties cannot be read, though the project's own can", async () => {
    tempVault({ 'Models/Broken.md': '---\ntitle: Offer: frontend\n---\n' }, vault);
    settings.projects.template = 'Models/Broken';
    const refused = await createTask(authoring, site({ template: '[[Models/Offer]]' }), {
      title: 'X',
      status: 'To do',
      createdAt: now,
    }).catch((error) => error);
    expect(refused).toBeInstanceOf(UnreadablePropertiesError);
    expect((refused as Error).message).toContain('Models/Broken.md');
    expect(existsSync(join(vault, 'Projects/Site/Tasks/X.md'))).toBe(false);
  });

  it('starts from a template saved with a byte order mark as from any other', async () => {
    tempVault({ 'Models/Bom.md': '\uFEFF---\nstatus:\ncompany: Acme\n---\n# {{title}}\n' }, vault);
    const path = await createTask(authoring, site({ template: '[[Models/Bom]]' }), {
      title: 'Job',
      status: 'To do',
      createdAt: now,
    });
    expect(read(path)).toBe('---\nstatus: To do\ncompany: Acme\nhistory:\n  - 2026-12-12 To do\n---\n# Job\n');
  });

  it('is a bare note with its status without a template', async () => {
    const path = await createTask(authoring, site(), { title: 'Ship', status: 'To do', createdAt: now });
    expect(read(path)).toBe('---\nstatus: To do\nhistory:\n  - 2026-12-12 To do\n---\n');
  });

  it("dates its first status in the vault's format, or as the history of its template is (ADR 0053)", async () => {
    tempVault({ 'Models/Dated.md': '---\nstatus:\nhistory:\n  - 2026-12-01 Drafted\n---\n' }, vault);
    const task = { status: 'To do', createdAt: now, dateFormat: 'DD-MM-YYYY' };
    const bare = await createTask(authoring, site(), { ...task, title: 'Ship' });
    expect(readProperties(read(bare)).history).toEqual(['12-12-2026 To do']);
    const dated = await createTask(authoring, site({ template: '[[Models/Dated]]' }), { ...task, title: 'Job' });
    expect(readProperties(read(dated)).history).toEqual(['2026-12-01 Drafted', '2026-12-12 To do']);
  });

  it('links a sub-task to its parent', async () => {
    const path = await createTask(authoring, site(), {
      title: 'Write docs',
      status: 'To do',
      parent: 'Projects/Site/Plan.md',
      createdAt: now,
    });
    expect(readProperties(read(path))).toMatchObject({ status: 'To do', parent: '[[Projects/Site/Plan|Plan]]' });
  });

  it("goes into the project's tasks folder, created with the first task, or into the project when the folder is empty", async () => {
    expect(await createTask(authoring, site(), { title: 'Ship', status: 'To do', createdAt: now })).toBe(
      'Projects/Site/Tasks/Ship.md',
    );
    const atRoot = { ...authoring, settings: { ...settings, projects: { ...settings.projects, tasksFolder: '' } } };
    expect(await createTask(atRoot, site(), { title: 'Launch', status: 'To do', createdAt: now })).toBe(
      'Projects/Site/Launch.md',
    );
  });

  it("keeps the project note's name for the project note, even before it exists", async () => {
    await expect(
      createTask(authoring, site(), { title: 'site', status: 'To do', createdAt: now }),
    ).rejects.toBeInstanceOf(NoteExistsError);
    expect(readdirSync(join(vault, 'Projects', 'Site'))).toEqual(['Plan.md']);
  });

  it('refuses a title a note of the project already has, wherever it sits, so no link to it becomes ambiguous', async () => {
    await expect(
      createTask(authoring, site(), { title: 'plan', status: 'Done', createdAt: now }),
    ).rejects.toBeInstanceOf(NoteExistsError);
    expect(existsSync(join(vault, 'Projects/Site/Tasks'))).toBe(false);
    expect(
      await createTask(authoring, site({}, ['Projects/Site/Planning.md']), {
        title: 'Plan',
        status: 'Done',
        createdAt: now,
      }),
    ).toBe('Projects/Site/Tasks/Plan.md');
  });

  it('never overwrites a note, and refuses a title that leaves nothing usable', async () => {
    tempVault({ 'Projects/Site/Tasks/Ship.md': 'mine' }, vault);
    await expect(
      createTask(authoring, site({}, []), { title: 'ship', status: 'Done', createdAt: now }),
    ).rejects.toBeInstanceOf(NoteExistsError);
    expect(read('Projects/Site/Tasks/Ship.md')).toBe('mine');
    await expect(
      createTask(authoring, site(), { title: '???', status: 'Done', createdAt: now }),
    ).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('refuses a template whose properties cannot be read, rather than write a task without a status', async () => {
    tempVault({ 'Models/Broken.md': '---\ntitle: Offer: frontend\n---\n' }, vault);
    await expect(
      createTask(authoring, site({ template: '[[Models/Broken]]' }), { title: 'X', status: 'To do', createdAt: now }),
    ).rejects.toBeInstanceOf(UnreadablePropertiesError);
    expect(existsSync(join(vault, 'Projects/Site/Tasks/X.md'))).toBe(false);
  });
});
