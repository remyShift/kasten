import { randomBytes } from 'node:crypto';
import { link, mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isInsideVault, vaultSegments } from '@/shared/vault-path';

/**
 * The single writer of the vault (ADR 0002). It only creates notes for now: it never overwrites,
 * never writes outside the vault or into a hidden folder, and a note appears whole or not at all.
 */

export class InvalidNotePathError extends Error {
  constructor(path: string) {
    super(`Not a note path inside the vault: ${path}`);
  }
}

export class NoteExistsError extends Error {
  constructor(path: string) {
    super(`A note already exists at ${path}`);
  }
}

/** Characters Obsidian refuses in file names, or that break its links, and control characters. */
const FORBIDDEN = /[\\/:*?"<>|#^[\]\p{Cc}]/gu;
/** File systems cap a name at 255 bytes: keep room for `.md` and a margin. */
const MAX_NAME_BYTES = 240;
const MAX_SEGMENT_BYTES = 255;

/** The longest start of a text that fits in a UTF-8 byte budget, cut between characters. */
function fitBytes(text: string, budget: number): string {
  let bytes = 0;
  let out = '';
  for (const char of text) {
    bytes += Buffer.byteLength(char, 'utf8');
    if (bytes > budget) break;
    out += char;
  }
  return out;
}

/** A note file name for a title, or null when nothing usable is left. Accents and case are kept. */
export function noteFileName(title: string): string | null {
  const cleaned = title
    .normalize('NFC')
    .replace(FORBIDDEN, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\.md$/i, '')
    .replace(/^\.+/, '');
  const name = fitBytes(cleaned, MAX_NAME_BYTES).trim();
  return name ? `${name}.md` : null;
}

const sameName = (a: string, b: string) => a.normalize('NFC').toLowerCase() === b.normalize('NFC').toLowerCase();

/** The entry of a folder with this name, ignoring case, so a note never lands in a twin folder. */
async function existingEntry(dir: string, name: string, kind: 'dir' | 'any'): Promise<string | null> {
  const entries = await readdir(dir, { withFileTypes: true });
  const match = entries.find((e) => sameName(e.name, name) && (kind === 'any' || e.isDirectory() || e.isSymbolicLink()));
  return match?.name ?? null;
}

const errorCode = (error: unknown) => (error as NodeJS.ErrnoException).code;

/** Creates a note at a vault-relative path and returns the path it was written to. */
export async function createNote(vaultDir: string, relativePath: string, body: string): Promise<string> {
  const segments = vaultSegments(relativePath);
  if (!segments || !segments.at(-1)?.toLowerCase().endsWith('.md')) throw new InvalidNotePathError(relativePath);
  if (segments.some((s) => Buffer.byteLength(s, 'utf8') > MAX_SEGMENT_BYTES || /\p{Cc}/u.test(s))) throw new InvalidNotePathError(relativePath);
  const fileName = segments.pop() as string;

  const folders: string[] = [];
  for (const segment of segments) {
    const parent = join(vaultDir, ...folders);
    const existing = await existingEntry(parent, segment, 'dir');
    if (!existing) await mkdir(join(parent, segment)).catch((e) => (errorCode(e) === 'EEXIST' ? undefined : Promise.reject(e)));
    folders.push(existing ?? segment);
    if (!isInsideVault(vaultDir, join(vaultDir, ...folders))) throw new InvalidNotePathError(relativePath);
  }

  const dir = join(vaultDir, ...folders);
  const notePath = [...folders, fileName].join('/');
  if (await existingEntry(dir, fileName, 'any')) throw new NoteExistsError(notePath);

  // Write a hidden temporary file, then link it to its name: the link fails if the name was taken
  // meanwhile, so a note that appeared during the write is never overwritten (unlike a rename).
  const temp = join(dir, `.tiroir-${randomBytes(4).toString('hex')}.tmp`);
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
