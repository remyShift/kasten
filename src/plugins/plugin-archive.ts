import { gunzipSync } from 'node:zlib';

/**
 * A plugin's release archive, a gzipped tar with the plugin's files at its root, read in memory so
 * that nothing is written before its hash is checked (ADR 0033).
 */

export type PluginFiles = Map<string, Uint8Array>;

/** Far above any bundle a tab needs; it keeps a hostile archive from filling memory. */
export const MAX_PLUGIN_BYTES = 52_428_800;

const BLOCK = 512;
const SPACE = 0x20;

/** Where each field of a tar header starts and ends. */
enum Field {
  NameEnd = 100,
  SizeStart = 124,
  SizeEnd = 136,
  ChecksumStart = 148,
  ChecksumEnd = 156,
  MagicStart = 257,
  MagicEnd = 263,
  PrefixStart = 345,
  PrefixEnd = 500,
}
const FILE_TYPES = new Set(['0', '\0']);
const FOLDER_TYPE = '5';
/** GNU tar writes a name longer than 100 bytes as an entry of its own before the file. */
const GNU_LONG_NAME = 'L';
/** POSIX tar does the same through extended headers, which may also carry attributes ignored here. */
const PAX_HEADER = 'x';
const PAX_GLOBAL_HEADER = 'g';

/** The files read so far, and the folders they sit in. */
interface Bundle {
  files: PluginFiles;
  /** Where each file and folder lands on a disk that ignores case and Unicode normalisation, as macOS's does. */
  places: Set<string>;
  /** Each folder's place, with the spelling the first path through it gave. */
  folders: Map<string, string>;
}

interface Header {
  type: string;
  name: string;
  size: number;
}

/** The files, or null for an archive that does not read or holds a link, a device or a path leaving its root. */
export function readPluginArchive(gzipped: Uint8Array): PluginFiles | null {
  const tar = gunzip(gzipped);
  return tar && readEntries(tar);
}

function gunzip(gzipped: Uint8Array): Uint8Array | null {
  try {
    return new Uint8Array(gunzipSync(gzipped, { maxOutputLength: MAX_PLUGIN_BYTES }));
  } catch {
    return null;
  }
}

function readEntries(tar: Uint8Array): PluginFiles | null {
  const bundle: Bundle = { files: new Map(), places: new Set(), folders: new Map() };
  let pendingName: string | null = null;
  let at = 0;
  while (at + BLOCK <= tar.length) {
    const block = tar.subarray(at, at + BLOCK);
    if (block.every((byte) => byte === 0)) return bundle.files;
    const header = readHeader(block);
    const start = at + BLOCK;
    if (!header || start + header.size > tar.length) return null;
    const content = tar.slice(start, start + header.size);
    at = start + Math.ceil(header.size / BLOCK) * BLOCK;
    const read = readEntry({ header, content }, pendingName, bundle);
    if (read === null) return null;
    pendingName = read.pendingName;
  }
  // No end marker: the archive was cut short.
  return null;
}

/** What one entry adds: a file to the plugin, or the name of the entry after it. */
function readEntry(
  { header, content }: { header: Header; content: Uint8Array },
  pendingName: string | null,
  bundle: Bundle,
): { pendingName: string | null } | null {
  if (header.type === GNU_LONG_NAME) return { pendingName: cString(content) };
  if (header.type === PAX_HEADER) return { pendingName: paxPath(content) ?? pendingName };
  if (header.type === PAX_GLOBAL_HEADER || header.type === FOLDER_TYPE) return { pendingName: null };
  if (!FILE_TYPES.has(header.type)) return null;
  return addFile(bundle, pendingName ?? header.name, content) ? { pendingName: null } : null;
}

/** False refuses the archive: a path that could land outside the plugin's folder, or one given twice. */
function addFile(bundle: Bundle, rawPath: string, content: Uint8Array): boolean {
  const path = rawPath.replace(/^(\.\/)+/, '');
  if (path.startsWith('/') || path.includes('\\')) return false;
  const segments = path.split('/');
  if (segments.some((segment) => segment === '' || segment === '..')) return false;
  // Hidden files are left out, as the hash leaves them out (ADR 0031): macOS adds `._` files to an archive.
  if (segments.some((segment) => segment.startsWith('.'))) return true;
  if (!claimsPlace(bundle, path)) return false;
  bundle.files.set(path, content);
  return true;
}

/**
 * Whether no file or folder holds this place yet: `lib` and `lib/x.js`, `README.md` and `readme.md`, or
 * `lib/a.js` and `Lib/b.js` cannot all be written as read on macOS, and the folder would no longer hash
 * as the registry pinned it. Folders are kept as files arrive, so a check costs the path's depth, not
 * the number of files read.
 */
function claimsPlace(bundle: Bundle, path: string): boolean {
  const place = placeOf(path);
  const parents = parentFolders(path);
  if (bundle.places.has(place) || bundle.folders.has(place)) return false;
  if (!parents.every((parent) => fitsFolder(bundle, parent))) return false;
  for (const parent of parents) bundle.folders.set(placeOf(parent), parent);
  bundle.places.add(place);
  return true;
}

/** No file holds the folder's place, and every path through it spells it the same way. */
function fitsFolder({ places, folders }: Bundle, folder: string): boolean {
  const place = placeOf(folder);
  const spelling = folders.get(place);
  return !places.has(place) && (spelling === undefined || spelling === folder);
}

/** Where a path lands on a disk that ignores case and Unicode normalisation, as macOS's does. */
const placeOf = (path: string) => path.normalize('NFC').toLowerCase();

function parentFolders(path: string): string[] {
  const segments = path.split('/');
  return segments.slice(0, -1).map((_, at) => segments.slice(0, at + 1).join('/'));
}

function readHeader(block: Uint8Array): Header | null {
  if (!checksumHolds(block)) return null;
  const size = octal(block.subarray(Field.SizeStart, Field.SizeEnd));
  if (size === null) return null;
  const name = cString(block.subarray(0, Field.NameEnd));
  // The type flag is the byte after the checksum. Only POSIX ustar has a prefix there, its magic ending in a NUL; GNU tar keeps other fields at the same place.
  const posix =
    cString(block.subarray(Field.MagicStart, Field.MagicEnd)) === 'ustar' && block[Field.MagicEnd - 1] === 0;
  const prefix = posix ? cString(block.subarray(Field.PrefixStart, Field.PrefixEnd)) : '';
  return { type: String.fromCharCode(block[Field.ChecksumEnd]!), name: prefix ? `${prefix}/${name}` : name, size };
}

function checksumHolds(block: Uint8Array): boolean {
  const recorded = octal(block.subarray(Field.ChecksumStart, Field.ChecksumEnd));
  // The checksum is computed with its own field read as spaces.
  const inField = (at: number) => at >= Field.ChecksumStart && at < Field.ChecksumEnd;
  const sum = block.reduce((total, byte, at) => total + (inField(at) ? SPACE : byte), 0);
  return recorded === sum;
}

/** A numeric field; the base-256 form GNU uses for sizes above 8 GB is refused with them. */
function octal(field: Uint8Array): number | null {
  const digits = cString(field).trim();
  return /^[0-7]+$/.test(digits) ? Number.parseInt(digits, 8) : null;
}

function cString(bytes: Uint8Array): string {
  const end = bytes.indexOf(0);
  return new TextDecoder().decode(end === -1 ? bytes : bytes.subarray(0, end));
}

/** Records read `<length> <key>=<value>\n`, the length counting bytes, the record's own included. */
function paxPath(content: Uint8Array): string | null {
  let path: string | null = null;
  let at = 0;
  while (at < content.length) {
    const space = content.indexOf(SPACE, at);
    const length = Number.parseInt(new TextDecoder().decode(content.subarray(at, space)), 10);
    if (space === -1 || !Number.isInteger(length) || length <= 0) return path;
    const record = new TextDecoder().decode(content.subarray(space + 1, at + length - 1));
    if (record.startsWith('path=')) path = record.slice('path='.length);
    at += length;
  }
  return path;
}
