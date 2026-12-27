import { splitNote } from '@/vault-index/frontmatter';
import { NoteConflictError, readForEdit, updateNote } from './writer';

export class NotACheckboxError extends Error {
  constructor(line: number) {
    super(`No checkbox to flip on line ${line} of the body`);
  }
}

/** Line breaks as the markdown parser counts them. */
const LINE_BREAK = /\r\n|\r|\n/g;
const AFTER_LINE_BREAK = /(?<=\n|\r(?!\n))/;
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

export async function setCheckbox(vaultDir: string, path: string, tick: Tick): Promise<{ version: string }> {
  const note = await readForEdit(vaultDir, path);
  if (note.version !== tick.version) throw new NoteConflictError(path, note);
  const changed = tick.checked ? tickLine(note.body, tick.line) : untickLine(note.body, tick.line);
  return updateNote(vaultDir, path, changed, tick.version);
}

/** `line` counts from 1, from the first line after the frontmatter. */
export function tickLine(raw: string, line: number): string {
  return replaceMark(raw, line, TICK);
}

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
