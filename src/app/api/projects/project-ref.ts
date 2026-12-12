import { PropertyConflictError, PropertyWriteError, UnreadablePropertiesError } from '@/authoring/properties';
import { ProjectExistsError, type ProjectRef } from '@/authoring/projects';
import { InvalidNotePathError, NoteExistsError } from '@/authoring/writer';
import { getIndex } from '@/vault-index/index-service';
import { createLinkResolver } from '@/vault-index/link-resolver';
import { findProjectsFolder, projectBoard, type ProjectBoard } from '@/vault-index/projects';
import { noteErrorStatus } from '../notes/note-errors';

/** The longest project, column or status name a request may carry. */
export const MAX_NAME_LENGTH = 200;

export interface FoundProject {
  ref: ProjectRef;
  board: ProjectBoard;
}

/** A project of the vault by its name (its folder's name), or null when there is none. */
export function findProject(name: string): FoundProject | null {
  const { db, settings } = getIndex();
  const root = findProjectsFolder(db, settings);
  if (!root || !name || name.includes('/') || name.startsWith('.')) return null;
  const board = projectBoard(db, settings, `${root}/${name}`);
  if (!board) return null;
  const resolve = createLinkResolver(db.prepare('SELECT path FROM notes').pluck().all() as string[]);
  const findNote = (target: string) => resolve(target, board.project.folder);
  return {
    ref: {
      name: board.project.name,
      folder: board.project.folder,
      root,
      properties: board.properties,
      findNote,
      notes: [...board.tasks, ...board.notes].map((note) => note.path),
    },
    board,
  };
}

/** The answer to a project or task write that failed for a reason the request explains; rethrows the others. */
export function projectWriteError(error: unknown): Response {
  if (error instanceof PropertyConflictError) return Response.json({ properties: error.current }, { status: 409 });
  if (error instanceof NoteExistsError || error instanceof ProjectExistsError)
    return Response.json({ error: 'exists' }, { status: 409 });
  if (error instanceof UnreadablePropertiesError || error instanceof PropertyWriteError)
    return Response.json({ error: error.message }, { status: 422 });
  if (error instanceof InvalidNotePathError || (error as NodeJS.ErrnoException | null)?.code === 'EILSEQ')
    return Response.json({ error: 'invalid name' }, { status: 400 });
  const status = noteErrorStatus(error);
  if (status === null) throw error;
  return Response.json({ error: (error as Error).message }, { status });
}
