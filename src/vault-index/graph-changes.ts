import { drawerOf, drawersFor, type Drawer, type DrawerSetting } from './drawers';
import { linksOf, noteOf, type SourceFile } from './graph-builder';
import { prepareLinksInsert, prepareNoteInsert, type RowId } from './graph-store';
import { createLinkResolver } from './link-resolver';
import { folderOf, titleOf } from './note-meta';
import { inTransaction, selectAll, selectOne, type Database } from './sqlite';

/**
 * Paths are written as the scan gives them: from the vault's root, in Unicode NFC. The caller leaves out the notes
 * the settings exclude: one moved into an excluded folder is `deleted`, one moved out of it is `written`.
 */
export type NoteChange =
  /** The note was created, or its content changed. */
  | { kind: 'written'; file: SourceFile }
  /** The file moved with its content untouched. */
  | { kind: 'renamed'; from: string; to: string }
  | { kind: 'deleted'; path: string };

/**
 * Applies changes, in the order they happened, to an index `replaceGraph` has filled, and leaves in it what
 * `replaceGraph` would write for the same files. All in one transaction: an error undoes every change of the call.
 * Gives back the drawers, whose order can change with the notes they hold. Changed settings need a full rebuild.
 */
export function applyNoteChanges(db: Database, changes: NoteChange[], drawerSetting: DrawerSetting): Drawer[] {
  return inTransaction(db, () => {
    const pathsBefore = indexedPaths(db);
    for (const change of changes) applyChange(db, change);
    const paths = indexedPaths(db);
    const drawers = drawersFor(drawerSetting, paths);
    fileIntoDrawers(db, drawers);
    const samePaths =
      paths.length === pathsBefore.length && paths.every((path, position) => path === pathsBefore[position]);
    resolveLinks(db, paths, samePaths ? 'unresolved' : 'all');
    return drawers;
  });
}

/** In the order a rebuild would read them: two paths that differ only by case are told apart by it. */
function indexedPaths(db: Database): string[] {
  return selectAll<{ path: string }>(db.prepare('SELECT path FROM notes ORDER BY rowid')).map(({ path }) => path);
}

function applyChange(db: Database, change: NoteChange): void {
  switch (change.kind) {
    case 'written':
      return writeNote(db, change.file);
    case 'renamed':
      return renameNote(db, change.from, change.to);
    case 'deleted':
      return deleteNote(db, change.path);
  }
}

/** The note gets no drawer and its links no target yet: both depend on the notes there once every change is applied. */
function writeNote(db: Database, file: SourceFile): void {
  const note = noteOf(file, []);
  const links = linksOf(note, () => null);
  const rowid = rowIdOf(db, note.path);
  deleteNote(db, note.path);
  prepareNoteInsert(db)(note, rowid);
  prepareLinksInsert(db)(note.path, links);
}

function renameNote(db: Database, from: string, to: string): void {
  const rowid = rowIdOf(db, from);
  if (rowid === null) throw new Error(`Cannot rename a note the index does not hold: ${from}`);
  const title = titleOf(to);
  db.prepare('UPDATE notes SET path = ?, title = ?, folder = ? WHERE rowid = ?').run(to, title, folderOf(to), rowid);
  db.prepare('UPDATE notes_fts SET path = ?, title = ? WHERE rowid = ?').run(to, title, rowid);
  // Its relative links start from its new folder.
  db.prepare('UPDATE links SET src = ?, target_path = NULL WHERE src = ?').run(to, from);
}

/** A note the index does not hold is already gone from it. */
function deleteNote(db: Database, path: string): void {
  const rowid = rowIdOf(db, path);
  if (rowid === null) return;
  db.prepare('DELETE FROM notes WHERE rowid = ?').run(rowid);
  db.prepare('DELETE FROM notes_fts WHERE rowid = ?').run(rowid);
  db.prepare('DELETE FROM links WHERE src = ?').run(path);
}

function rowIdOf(db: Database, path: string): RowId | null {
  return selectOne<{ rowid: RowId }>(db.prepare('SELECT rowid FROM notes WHERE path = ?'), path)?.rowid ?? null;
}

function fileIntoDrawers(db: Database, drawers: Drawer[]): void {
  const notes = selectAll<{ path: string; drawer: string | null }>(db.prepare('SELECT path, drawer FROM notes'));
  const update = db.prepare('UPDATE notes SET drawer = ? WHERE path = ?');
  for (const { path, drawer } of notes) {
    const wanted = drawerOf(path, drawers);
    if (wanted !== drawer) update.run(wanted, path);
  }
}

const LINKS_TO_RESOLVE = {
  all: 'SELECT rowid, src, target, target_path FROM links',
  /** Enough while no path changed: the links of a note written or renamed were left unresolved, the others keep their target. */
  unresolved: 'SELECT rowid, src, target, target_path FROM links WHERE target_path IS NULL',
};

function resolveLinks(db: Database, paths: string[], scope: keyof typeof LINKS_TO_RESOLVE): void {
  const links = selectAll<{ rowid: RowId; src: string; target: string; target_path: string | null }>(
    db.prepare(LINKS_TO_RESOLVE[scope]),
  );
  const resolve = createLinkResolver(paths);
  const update = db.prepare('UPDATE links SET target_path = ? WHERE rowid = ?');
  for (const link of links) {
    const targetPath = resolve(link.target, link.src);
    if (targetPath !== link.target_path) update.run(targetPath, link.rowid);
  }
}
