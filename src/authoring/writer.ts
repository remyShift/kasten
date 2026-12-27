import { createHash, randomBytes } from 'node:crypto';
import {
  chmod,
  link,
  lstat,
  mkdir,
  readdir,
  readFile,
  realpath,
  rename,
  stat,
  unlink,
  utimes,
  writeFile,
} from 'node:fs/promises';
import { basename, dirname, join, relative, sep } from 'node:path';
import toSystemTrash from 'trash';
import { isInsideVault } from '@/shared/resolve-vault-path';
import { vaultSegments } from '@/shared/vault-path';
import { InvalidNotePathError, NoteEncodingError, NoteExistsError, NoteNotFoundError } from './vault-access';

export interface EditableNote {
  body: string;
  version: string;
}

export class NoteConflictError extends Error {
  constructor(
    path: string,
    readonly current: EditableNote,
  ) {
    super(`The note changed on disk since it was read: ${path}`);
  }
}

export function contentVersion(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

// One write at a time per note in this process: two saves from the same version must not both pass
// the version check. Kept on globalThis because Next bundles each route with its own module copy.
const LOCKS_KEY = Symbol.for('kasten.writer-locks');
const locks = ((globalThis as Record<symbol, unknown>)[LOCKS_KEY] ??= new Map<string, Promise<unknown>>()) as Map<
  string,
  Promise<unknown>
>;

/**
 * One lock per note whatever the spelling of its path: on a case-insensitive disk (macOS, Windows),
 * `Inbox/Idea.md` and `inbox/idea.md` are the same file and must not be saved at the same time.
 */
export const noteLockKey = (absolutePath: string) => absolutePath.normalize('NFC').toLowerCase();

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const run = previous.catch(() => {}).then(task);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  try {
    return await run;
  } finally {
    if (locks.get(key) === tail) locks.delete(key);
  }
}

const MAX_SEGMENT_BYTES = 255;

const sameName = (a: string, b: string) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

async function existingEntry(dir: string, name: string, kind: 'dir' | 'any'): Promise<string | null> {
  const entries = await readdir(dir, { withFileTypes: true });
  const match = entries.find(
    (e) => sameName(e.name, name) && (kind === 'any' || e.isDirectory() || e.isSymbolicLink()),
  );
  return match?.name ?? null;
}

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException).code;

export async function findExistingNote(vaultDir: string, relativePath: string): Promise<string | null> {
  const segments = vaultSegments(relativePath);
  if (!segments) return null;
  const found: string[] = [];
  for (const [i, segment] of segments.entries()) {
    const entry = await existingEntry(
      join(vaultDir, ...found),
      segment,
      i === segments.length - 1 ? 'any' : 'dir',
    ).catch(() => null);
    if (!entry) return null;
    found.push(entry);
  }
  return found.join('/');
}

export function createNote(vaultDir: string, relativePath: string, body: string): Promise<string> {
  return withLock(`create:${noteLockKey(join(vaultDir, relativePath))}`, () =>
    writeNewFile(vaultDir, withExtension(relativePath, '.md'), body),
  );
}

export function createBase(vaultDir: string, relativePath: string, body: string): Promise<string> {
  return withLock(`create:${noteLockKey(join(vaultDir, relativePath))}`, () =>
    writeNewFile(vaultDir, withExtension(relativePath, '.base'), body),
  );
}

function withExtension(relativePath: string, extension: '.md' | '.base'): string {
  if (!relativePath.toLowerCase().endsWith(extension)) throw new InvalidNotePathError(relativePath);
  return relativePath;
}

async function writeNewFile(vaultDir: string, relativePath: string, body: string): Promise<string> {
  const segments = vaultSegments(relativePath);
  if (!segments || !segments.at(-1)) throw new InvalidNotePathError(relativePath);
  if (segments.some((s) => Buffer.byteLength(s, 'utf8') > MAX_SEGMENT_BYTES || /\p{Cc}/u.test(s)))
    throw new InvalidNotePathError(relativePath);
  const fileName = segments.pop() as string;

  const folders: string[] = [];
  for (const segment of segments) {
    const parent = join(vaultDir, ...folders);
    const existing = await existingEntry(parent, segment, 'dir');
    if (!existing)
      await mkdir(join(parent, segment)).catch((e) => (errorCode(e) === 'EEXIST' ? undefined : Promise.reject(e)));
    folders.push(existing ?? segment);
    if (!isInsideVault(vaultDir, join(vaultDir, ...folders))) throw new InvalidNotePathError(relativePath);
  }

  const dir = join(vaultDir, ...folders);
  const notePath = [...folders, fileName].join('/');
  if (await existingEntry(dir, fileName, 'any')) throw new NoteExistsError(notePath);

  // Write a hidden temporary file, then link it to its name: the link fails if the name was taken
  // meanwhile, so a note that appeared during the write is never overwritten (unlike a rename).
  const temp = join(dir, `.kasten-${randomBytes(4).toString('hex')}.tmp`);
  try {
    await writeFile(temp, body, { flag: 'wx' });
    try {
      await link(temp, join(dir, fileName));
    } catch (error) {
      if (errorCode(error) === 'EEXIST') throw new NoteExistsError(notePath);
      // A file system without hard links: fall back to an exclusive create, still never an overwrite.
      await writeFile(join(dir, fileName), body, { flag: 'wx' }).catch((e) =>
        Promise.reject(errorCode(e) === 'EEXIST' ? new NoteExistsError(notePath) : e),
      );
    }
  } finally {
    await unlink(temp).catch(() => {});
  }
  return notePath;
}

async function locateNote(vaultDir: string, relativePath: string): Promise<string> {
  const segments = vaultSegments(relativePath);
  if (!segments || !segments.at(-1)?.toLowerCase().endsWith('.md') || /\p{Cc}/u.test(relativePath))
    throw new InvalidNotePathError(relativePath);
  const candidate = join(vaultDir, ...segments);
  const refused = (error: unknown) => {
    const code = errorCode(error);
    if (code === 'ENOENT' || code === 'ENOTDIR') return new NoteNotFoundError(relativePath);
    if (code === 'ENAMETOOLONG' || code === 'ELOOP') return new InvalidNotePathError(relativePath);
    return error;
  };
  await lstat(candidate).catch((error) => Promise.reject(refused(error)));
  const real = await realpath(candidate).catch((error) => Promise.reject(refused(error)));
  const inside = relative(await realpath(vaultDir), real);
  // The resolved path must stay out of hidden folders too: a link may point into `.obsidian`.
  if (!isInsideVault(vaultDir, real) || inside.split(sep).some((s) => s.startsWith('.')))
    throw new InvalidNotePathError(relativePath);
  if (!(await stat(real)).isFile()) throw new InvalidNotePathError(relativePath);
  return real;
}

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);

interface CurrentNote extends EditableNote {
  bom: boolean;
}

async function readCurrent(file: string, relativePath: string): Promise<CurrentNote> {
  const bytes = await readFile(file).catch((error) =>
    Promise.reject(errorCode(error) === 'ENOENT' ? new NoteNotFoundError(relativePath) : error),
  );
  let body: string;
  try {
    // The decoder drops a leading byte order mark; it is put back on save.
    body = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new NoteEncodingError(relativePath);
  }
  return { body, version: contentVersion(bytes), bom: bytes.subarray(0, 3).equals(BOM) };
}

export async function readForEdit(vaultDir: string, relativePath: string): Promise<EditableNote> {
  const { body, version } = await readCurrent(await locateNote(vaultDir, relativePath), relativePath);
  return { body, version };
}

const editable = ({ body, version }: CurrentNote): EditableNote => ({ body, version });

export async function updateNote(
  vaultDir: string,
  relativePath: string,
  body: string,
  version: string,
): Promise<{ version: string }> {
  const file = await locateNote(vaultDir, relativePath);
  return withLock(`update:${noteLockKey(file)}`, async () => {
    const before = await readCurrent(file, relativePath);
    if (before.version !== version) throw new NoteConflictError(relativePath, editable(before));
    const bytes = Buffer.concat([before.bom ? BOM : Buffer.alloc(0), Buffer.from(body, 'utf8')]);

    // Checked once more, then renamed: the note is replaced whole or not at all, and the window for a change from
    // outside the app is a few milliseconds.
    const temp = join(dirname(file), `.kasten-${randomBytes(4).toString('hex')}.tmp`);
    try {
      await writeFile(temp, bytes, { flag: 'wx' });
      const replaced = await stat(file);
      await chmod(temp, replaced.mode & 0o777);
      const current = await readCurrent(file, relativePath);
      if (current.version !== version) throw new NoteConflictError(relativePath, editable(current));
      await rename(temp, file);
      await keepBirthTime(file, replaced.birthtime);
    } finally {
      await unlink(temp).catch(() => {});
    }
    return { version: contentVersion(bytes) };
  });
}

/**
 * Gives the renamed note back the birth time of the file it replaced: without a git history, the
 * loan card counts a note as created on its birth time (ADR 0026), and a save is not a creation.
 * APFS moves a birth time back when a modification time before it is set, so the note is dated
 * there first, then now. Elsewhere only the modification time moves. A failure here never fails the save.
 */
async function keepBirthTime(file: string, birthtime: Date): Promise<void> {
  const now = new Date();
  await utimes(file, now, birthtime)
    .then(() => utimes(file, now, now))
    .catch(() => {});
}

export type TrashOption = 'system' | 'local' | 'none';

const VAULT_TRASH = '.trash';

export async function deleteNote(
  vaultDir: string,
  { path: relativePath, version }: { path: string; version: string },
  trashOption: TrashOption,
): Promise<void> {
  const file = await locateNote(vaultDir, relativePath);
  return withLock(`update:${noteLockKey(file)}`, async () => {
    const current = await readCurrent(file, relativePath);
    if (current.version !== version) throw new NoteConflictError(relativePath, editable(current));
    if (trashOption === 'system') return toSystemTrash([file], { glob: false });
    if (trashOption === 'local') return moveToVaultTrash(vaultDir, file);
    return unlink(file);
  });
}

async function moveToVaultTrash(vaultDir: string, file: string): Promise<void> {
  const trash = join(vaultDir, VAULT_TRASH);
  await mkdir(trash).catch((error) => (errorCode(error) === 'EEXIST' ? undefined : Promise.reject(error)));
  const name = basename(file, '.md');
  for (let number = 0; ; number++) {
    const placed = await placeInTrash(file, join(trash, number === 0 ? `${name}.md` : `${name} ${number}.md`));
    if (placed === 'taken') continue;
    if (placed === 'linked') await unlink(file);
    return;
  }
}

/**
 * A hard link fails when the name is taken, unlike a rename. Without hard links, a rename to a name checked free just
 * before.
 */
async function placeInTrash(file: string, target: string): Promise<'linked' | 'moved' | 'taken'> {
  try {
    await link(file, target);
    return 'linked';
  } catch (error) {
    if (errorCode(error) === 'EEXIST') return 'taken';
    const taken = await lstat(target).then(
      () => true,
      () => false,
    );
    if (taken) return 'taken';
    await rename(file, target);
    return 'moved';
  }
}
