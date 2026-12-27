import type { TrashOption } from '@/authoring/writer';
import type { TaskDeletion } from './peek-data';
import type { DeletionRefusal, Outcome, ProjectActions, SaveConflict, SaveOutcome } from './projects-host';
import {
  HTTP_BAD_REQUEST,
  HTTP_CONFLICT,
  HTTP_CREATED,
  HTTP_NOT_FOUND,
  HTTP_UNPROCESSABLE,
  refusalOf,
  sendJson,
} from './responses';

const TASKS = '/api/tasks';
const PROJECTS = '/api/projects';

interface SiteActionsOptions {
  reload: () => Promise<void>;
  deletion: TaskDeletion | null;
  confirmDeletion: (trash: TrashOption, title: string) => boolean;
}

export function siteActions({ reload, deletion, confirmDeletion }: SiteActionsOptions): ProjectActions {
  return {
    moveTask: ({ path, from, to }) => moveTask(reload, { path, set: { status: to }, expect: { status: from } }),
    createTask: (task) => createTask(reload, task),
    saveNote: (save) => saveNote(reload, save),
    deleteTask:
      deletion &&
      (async ({ path, title }) => {
        if (!confirmDeletion(deletion.trash, title)) return { ok: false, refused: 'cancelled' };
        return deleteTask(reload, { path, ...deletion });
      }),
    saveColumns: (change) => saveColumns(reload, change),
    createProject,
    createObsidianView: (project) => create(reload, `${PROJECTS}/obsidian-view`, { project }),
    createTaskTemplate: (project) => create(reload, `${PROJECTS}/template`, { project }),
    createGeneralTemplate: () => create(reload, `${PROJECTS}/general-template`, {}),
  };
}

type Reload = SiteActionsOptions['reload'];
type Answer<Action extends keyof ProjectActions> = ReturnType<NonNullable<ProjectActions[Action]>>;
const DONE = { ok: true } as const;

const behind = (response: Response | null) => response?.status === HTTP_CONFLICT || response?.status === HTTP_NOT_FOUND;

async function moveTask(reload: Reload, request: unknown): Answer<'moveTask'> {
  const response = await sendJson(TASKS, 'PATCH', request);
  if (response?.ok || behind(response)) await reload();
  if (response?.ok) return DONE;
  const reasons = {
    [HTTP_CONFLICT]: 'conflict',
    [HTTP_NOT_FOUND]: 'gone',
    [HTTP_UNPROCESSABLE]: 'unreadable',
  } as const;
  return { ok: false, refused: refusalOf(response, reasons) };
}

async function createTask(reload: Reload, task: unknown): Answer<'createTask'> {
  const response = await sendJson(TASKS, 'POST', task);
  if (response?.status === HTTP_CREATED) {
    await reload();
    return DONE;
  }
  const reasons = {
    [HTTP_CONFLICT]: 'exists',
    [HTTP_BAD_REQUEST]: 'invalid',
    [HTTP_UNPROCESSABLE]: 'template-broken',
  } as const;
  return { ok: false, refused: refusalOf(response, reasons) };
}

const BODY_READS_AS_PROPERTIES = 'body-reads-as-properties';

async function saveNote(reload: Reload, save: unknown): Promise<SaveOutcome> {
  const response = await sendJson(TASKS, 'PATCH', save);
  if (response?.ok) {
    await reload();
    return DONE;
  }
  if (response?.status === HTTP_CONFLICT) {
    const now = (await response.json().catch(() => ({ properties: {} }))) as SaveConflict;
    await reload();
    return { ok: false, refused: 'conflict', now };
  }
  if ((await codeOf(response)) === BODY_READS_AS_PROPERTIES) return { ok: false, refused: BODY_READS_AS_PROPERTIES };
  const reasons = { [HTTP_NOT_FOUND]: 'gone', [HTTP_UNPROCESSABLE]: 'unreadable' } as const;
  return { ok: false, refused: refusalOf(response, reasons) };
}

const DELETION_CODES: DeletionRefusal[] = ['has-subtasks', 'trash-changed'];

async function deleteTask(reload: Reload, request: { path: string } & TaskDeletion): Promise<Outcome<DeletionRefusal>> {
  const response = await sendJson(TASKS, 'DELETE', request);
  if (response?.ok) return DONE;
  const code = await codeOf(response);
  if (behind(response)) await reload();
  const reasons = { [HTTP_CONFLICT]: 'conflict', [HTTP_NOT_FOUND]: 'gone' } as const;
  return { ok: false, refused: DELETION_CODES.find((known) => known === code) ?? refusalOf(response, reasons) };
}

async function saveColumns(reload: Reload, change: unknown): Answer<'saveColumns'> {
  const response = await sendJson(PROJECTS, 'PATCH', change);
  if (response?.ok || response?.status === HTTP_CONFLICT) await reload();
  if (response?.ok) return DONE;
  const reasons = {
    [HTTP_CONFLICT]: 'conflict',
    [HTTP_BAD_REQUEST]: 'invalid',
    [HTTP_UNPROCESSABLE]: 'unreadable',
  } as const;
  return { ok: false, refused: refusalOf(response, reasons) };
}

async function createProject(name: string): Answer<'createProject'> {
  const response = await sendJson(PROJECTS, 'POST', { name });
  if (response?.status === HTTP_CREATED) return { ok: true, name: ((await response.json()) as { name: string }).name };
  const reasons = { [HTTP_CONFLICT]: 'exists', [HTTP_BAD_REQUEST]: 'invalid' } as const;
  return { ok: false, refused: refusalOf(response, reasons) };
}

async function create(reload: Reload, url: string, body: unknown): Answer<'createObsidianView'> {
  const response = await sendJson(url, 'POST', body);
  if (!response?.ok) return { ok: false, refused: refusalOf(response, { [HTTP_CONFLICT]: 'exists' } as const) };
  await reload();
  return DONE;
}

async function codeOf(response: Response | null): Promise<string | undefined> {
  const { code } = ((await response?.json().catch(() => null)) ?? {}) as { code?: string };
  return code;
}
