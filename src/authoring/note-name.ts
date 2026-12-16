/** Characters Obsidian refuses in file names, or that break its links, and control characters. */
const FORBIDDEN = /[\\/:*?"<>|#^[\]\p{Cc}]/gu;
/** File systems cap a name at 255 bytes: keep room for `.md` and a margin. */
const MAX_NAME_BYTES = 240;

/** The file name of a note with this title, accents and case kept; null when nothing usable is left. */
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

/** Cuts between characters, never inside a multi-byte one. */
function fitBytes(text: string, budget: number): string {
  const encoder = new TextEncoder();
  let bytes = 0;
  let out = '';
  for (const char of text) {
    bytes += encoder.encode(char).length;
    if (bytes > budget) break;
    out += char;
  }
  return out;
}
