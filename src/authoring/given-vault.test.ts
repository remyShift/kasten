import { beforeEach, describe, expect, it } from 'vitest';
import { captureNote } from './capture';
import { createProject, createTask, createTaskTemplate, updateProjectNote, type ProjectAuthoring } from './projects';
import { PropertyConflictError, updateTask } from './properties';
import { NoteExistsError, NoteNotFoundError, type VaultAccess } from './vault-access';

/** A vault that is not the disk: stands for the one the Obsidian plugin gives. */
function vaultInMemory(files: Map<string, string>): VaultAccess {
  const create = async (path: string, text: string) => {
    if (files.has(path)) throw new NoteExistsError(path);
    files.set(path, text);
    return path;
  };
  return {
    readNote: async (path) => files.get(path) ?? null,
    changeNote: async (path, change) => {
      const text = files.get(path);
      if (text === undefined) throw new NoteNotFoundError(path);
      files.set(path, change(text));
    },
    createNote: create,
    createBase: create,
    findPath: async (path) => [...files.keys()].find((file) => file === path || file.startsWith(`${path}/`)) ?? null,
  };
}

const createdAt = new Date(2026, 11, 12);
const project = { name: 'Site', folder: 'Projects/Site', root: 'Projects', properties: {} };
let files: Map<string, string>;
let authoring: ProjectAuthoring;

beforeEach(() => {
  files = new Map();
  authoring = {
    vault: vaultInMemory(files),
    settings: {
      locale: 'en',
      templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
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
    },
  };
});

describe('projects in a vault the caller gives (ADR 0040)', () => {
  it('are created, set up and filled with tasks in that vault', async () => {
    await createProject(authoring, 'Projects', 'Site');
    await updateProjectNote(authoring, project, { set: { columns: ['A', 'B'] }, expect: { columns: null } });
    await createTaskTemplate(authoring, project);
    await createTask(authoring, project, { title: 'Ship', status: 'A', createdAt });
    expect([...files.keys()]).toEqual([
      'Projects/Site/Site.md',
      'Projects/Site/Site.base',
      'Projects/Task template - Site.md',
      'Projects/Site/Tasks/Ship.md',
    ]);
    expect(files.get('Projects/Site/Site.md')).toBe(
      '---\ncolumns:\n  - A\n  - B\ntemplate: "[[Projects/Task template - Site]]"\n---\n',
    );
  });

  it('have their tasks changed there, refused when a property is not the one the user saw', async () => {
    const path = await createTask(authoring, project, { title: 'Ship', status: 'To do', createdAt });
    await updateTask(authoring.vault, path, { set: { status: 'Done' }, expect: { status: 'To do' }, at: createdAt });
    const done = '---\nstatus: Done\nhistory:\n  - 2026-12-12 To do\n  - 2026-12-12 Done\n---\n';
    expect(files.get(path)).toBe(done);
    await expect(
      updateTask(authoring.vault, path, { set: { status: 'Blocked' }, expect: { status: 'To do' } }),
    ).rejects.toBeInstanceOf(PropertyConflictError);
    expect(files.get(path)).toBe(done);
  });
});

describe('a capture in a vault the caller gives (ADR 0051)', () => {
  const settings = {
    locale: 'en',
    captureFolder: 'Inbox',
    captureTemplate: 'Models/Capture',
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
  };
  const file = (title: string) =>
    captureNote({ vault: authoring.vault, settings }, { title, text: 'Mine.' }, createdAt);

  it('is filed there after its template, never over another note', async () => {
    files.set('Models/Capture.md', '---\ncreated: {{date}}\n---\n');
    expect(await file('Idea')).toBe('Inbox/Idea.md');
    const filed = '---\ncreated: 2026-12-12\n---\n\nMine.';
    expect(files.get('Inbox/Idea.md')).toBe(filed);
    await expect(file('Idea')).rejects.toBeInstanceOf(NoteExistsError);
    expect(files.get('Inbox/Idea.md')).toBe(filed);
  });
});
