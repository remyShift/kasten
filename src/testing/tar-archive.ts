import { gzipSync } from 'node:zlib';

/** One entry of a tar archive built by hand, to give the archive reader what a real `tar` would not write. */
export interface TarEntry {
  path: string;
  content?: string | Uint8Array;
  /** The tar type flag: `0` a file (the default), `5` a folder, `2` a symbolic link, `L` a GNU long name. */
  type?: string;
  linkTarget?: string;
}

const BLOCK = 512;
const OCTAL = 8;
// The offsets of a POSIX tar header, written here independently of the reader's.
const NAME_LENGTH = 100;
const SIZE_AT = 124;
const SIZE_DIGITS = 11;
const CHECKSUM_AT = 148;
const CHECKSUM_LENGTH = 8;
const CHECKSUM_DIGITS = 6;
const TYPE_AT = 156;
const LINK_AT = 157;
const MAGIC_AT = 257;

export function tarGz(entries: TarEntry[]): Uint8Array {
  const blocks = entries.flatMap((entry) => {
    const content =
      typeof entry.content === 'string' ? new TextEncoder().encode(entry.content) : (entry.content ?? new Uint8Array());
    return [header(entry, content.length), padded(content)];
  });
  const endMarker = new Uint8Array(BLOCK + BLOCK);
  return new Uint8Array(gzipSync(Buffer.concat([...blocks, endMarker])));
}

function header(entry: TarEntry, size: number): Uint8Array {
  const block = Buffer.alloc(BLOCK);
  block.write(entry.path.slice(0, NAME_LENGTH), 0, 'utf8');
  block.write(`${size.toString(OCTAL).padStart(SIZE_DIGITS, '0')}\0`, SIZE_AT);
  block.write(entry.type ?? '0', TYPE_AT);
  block.write(entry.linkTarget ?? '', LINK_AT);
  block.write('ustar\x0000', MAGIC_AT);
  block.fill(' ', CHECKSUM_AT, CHECKSUM_AT + CHECKSUM_LENGTH);
  const checksum = block.reduce((sum, byte) => sum + byte, 0);
  block.write(`${checksum.toString(OCTAL).padStart(CHECKSUM_DIGITS, '0')}\0 `, CHECKSUM_AT);
  return block;
}

function padded(content: Uint8Array): Uint8Array {
  const out = new Uint8Array(Math.ceil(content.length / BLOCK) * BLOCK);
  out.set(content);
  return out;
}
