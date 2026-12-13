import { splitNote } from '@/vault-index/frontmatter';
import { NoteConflictError, readForEdit, updateNote } from './writer';

/**
 * Ticking a note's checkboxes from the note page (ADR 0024): one character between the brackets
 * changes, every other byte of the note stays as it was.
 */

/** The line the page showed as a checkbox is not one on disk, or not in the state the page showed. */
export class NotACheckboxError extends Error {
  constructor(line: number) {
    super(`No checkbox to flip on line ${line} of the body`);
  }
}

/** Line breaks as the markdown parser counts them. */
const LINE_BREAK = /\r\n|\r|\n/g;
/** Splits right after each line break, so every line keeps its own. */
const AFTER_LINE_BREAK = /(?<=\n|\r(?!\n))/;
/** Quote markers, a list marker, then the box: GFM's task list item, the only kind it renders as a box. */
const CHECKBOX = /^((?:[ \t]*>)*[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[)([ xX])(\])(?=[ \t\r\n]|$)/;
interface MarkChange {
  from: RegExp;
  to: string;
}
const TICK: MarkChange = { from: / /, to: 'x' };
const UNTICK: MarkChange = { from: /[xX]/, to: ' ' };

export interface Tick {
  version: string;
  line: number;
  checked: boolean;
}

/** Sets one checkbox of a note, only if the note is still at the Version the page read (ADR 0024). */
export async function setCheckbox(vaultDir: string, path: string, tick: Tick): Promise<{ version: string }> {
  const note = await readForEdit(vaultDir, path);
  if (note.version !== tick.version) throw new NoteConflictError(path, note);
  const changed = tick.checked ? tickLine(note.body, tick.line) : untickLine(note.body, tick.line);
  // The writer checks the Version again under the note's lock, right before replacing it.
  return updateNote(vaultDir, path, changed, tick.version);
}

/** `line` counts from 1, from the first line after the frontmatter. */
export function tickLine(raw: string, line: number): string {
  return replaceMark(raw, line, TICK);
}

/** `line` counts as for `tickLine`. */
export function untickLine(raw: string, line: number): string {
  return replaceMark(raw, line, UNTICK);
}

function replaceMark(raw: string, line: number, change: MarkChange): string {
  const { body } = splitNote(raw);
  const frontmatterLines = raw.slice(0, raw.length - body.length).match(LINE_BREAK)?.length ?? 0;
  const lines = raw.split(AFTER_LINE_BREAK);
  const index = frontmatterLines + line - 1;
  const current = lines[index] ?? '';
  const box = CHECKBOX.exec(current);
  if (!box || !change.from.test(box[2] ?? '')) throw new NotACheckboxError(line);
  lines[index] = `${box[1]}${change.to}${box[3]}${current.slice(box[0].length)}`;
  return lines.join('');
}
