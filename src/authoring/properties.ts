import { formatDate } from '@/shared/dates';
import { parseProperties, type Properties, type PropertyValue } from '@/vault-index/frontmatter';
import type { VaultAccess } from './vault-access';

/**
 * Changes to a note's properties (ADR 0010). Only the lines of the properties that change are
 * rewritten: the rest of the frontmatter and the body stay byte for byte as Obsidian left them.
 */

export type PropertyChanges = Record<string, PropertyValue | null>;

/** A property changed since the user saw it: nothing was written, and these are the properties now. */
export class PropertyConflictError extends Error {
  constructor(
    path: string,
    readonly current: Properties,
  ) {
    super(`A property changed on disk since it was read: ${path}`);
  }
}

/** The body changed since the user read it: nothing was written, and this is the body now (ADR 0015). */
export class BodyConflictError extends Error {
  constructor(
    path: string,
    readonly current: EditableBody,
  ) {
    super(`The body changed on disk since it was read: ${path}`);
  }
}

/** The new body would start with a frontmatter of its own, so the note would read with other properties. */
export class BodyReadsAsPropertiesError extends Error {
  constructor(path: string) {
    super(`The new body would read as properties: ${path}`);
  }
}

/** A change came without the value the user saw for that property, so it could not be checked. */
export class UnexpectedChangeError extends Error {
  constructor(keys: string[]) {
    super(`No expected value for: ${keys.join(', ')}`);
  }
}

/** The note's frontmatter is not valid YAML: changing it could only make things worse. */
export class UnreadablePropertiesError extends Error {
  constructor(path: string) {
    super(`The frontmatter of this note cannot be read: ${path}`);
  }
}

/** The rewritten note would not read back as the properties asked for: nothing was written. */
export class PropertyWriteError extends Error {
  constructor(path: string) {
    super(`The change would alter other properties of this note: ${path}`);
  }
}

const RESERVED = /^(true|false|yes|no|on|off|y|n|null|~)$/i;
const NUMBER =
  /^[-+]?(\d[\d_]*(\.[\d_]*)?|\.\d+)([eE][-+]?\d+)?$|^0x[0-9a-f_]+$|^0o[0-7_]+$|^[-+]?0b[01_]+$|^[-+]?\.(inf|nan)$/i;
/** Base 60 (`10:30`), which the YAML parser reads as a number. */
const SEXAGESIMAL = /^[-+]?\d[\d_]*(:[0-5]?\d)+(\.[\d_]*)?$/;
const CONTROL = /\p{Cc}/u;
/** A date with a time, which the YAML parser reads as a timestamp; a date alone reads back as written. */
const TIMESTAMP = /^\d{4}-\d\d?-\d\d?([Tt]|\s+)\d\d?:\d\d:\d\d/;

/** A text as YAML reads it back: plain when it is unambiguous, double-quoted otherwise. */
function yamlText(value: string): string {
  const ambiguous =
    value === '' ||
    value !== value.trim() ||
    RESERVED.test(value) ||
    NUMBER.test(value) ||
    SEXAGESIMAL.test(value) ||
    TIMESTAMP.test(value) ||
    CONTROL.test(value) ||
    /^[[\]{}#&*!|>'"%@`,]/.test(value) ||
    /^[-?:](\s|$)/.test(value) ||
    /:(\s|$)|\s#/.test(value);
  return ambiguous ? JSON.stringify(value) : value;
}

function propertyLines(key: string, value: PropertyValue): string[] {
  if (!Array.isArray(value)) return [`${key}: ${yamlScalar(value)}`];
  if (value.length === 0) return [`${key}: []`];
  return [`${key}:`, ...value.map((item) => `  - ${yamlScalar(item)}`)];
}

function yamlScalar(value: PropertyValue): string {
  if (typeof value === 'string') return yamlText(value);
  return Array.isArray(value) ? JSON.stringify(value) : String(value);
}

interface Line {
  text: string;
  /** The line's own break: `\n`, `\r\n`, or nothing for a last line without one. */
  eol: string;
}

function splitLines(text: string): Line[] {
  const lines: Line[] = [];
  let start = 0;
  while (start < text.length) {
    const nl = text.indexOf('\n', start);
    if (nl === -1) {
      lines.push({ text: text.slice(start), eol: '' });
      break;
    }
    const crlf = nl > start && text[nl - 1] === '\r';
    lines.push({ text: text.slice(start, crlf ? nl - 1 : nl), eol: crlf ? '\r\n' : '\n' });
    start = nl + 1;
  }
  return lines;
}

const join = (lines: Line[]) => lines.map((line) => line.text + line.eol).join('');
const DELIMITER = /^---[ \t]*$/;
const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface NoFrontmatter {
  lines: Line[];
  inner: null;
  /** The break to give new lines. */
  eol: string;
}

interface WithFrontmatter {
  lines: Line[];
  /** Between the delimiters. */
  inner: Line[];
  opening: Line;
  closing: Line;
  /** Index of the closing delimiter in `lines`. */
  end: number;
  eol: string;
}

type Frontmatter = NoFrontmatter | WithFrontmatter;

function frontmatterOf(text: string): Frontmatter {
  const lines = splitLines(text);
  const [opening] = lines;
  const eol = opening?.eol || '\n';
  const end =
    opening && DELIMITER.test(opening.text)
      ? lines.findIndex((line, index) => index > 0 && DELIMITER.test(line.text))
      : -1;
  const closing = lines[end];
  if (!opening || !closing) return { lines, inner: null, eol };
  return { lines, inner: lines.slice(1, end), opening, closing, end, eol };
}

interface Located {
  start: number;
  stop: number;
  keyLine: Line;
  last: Line;
}

/** Where a property's lines are in the frontmatter: its key line and its continuation lines, or null. */
function locate(inner: Line[], key: string): Located | null {
  const escaped = escapeRegExp(key);
  const keyPattern = new RegExp(`^(?:${escaped}|"${escaped}"|'${escaped}')[ \\t]*:(\\s|$)`);
  const start = inner.findIndex((line) => keyPattern.test(line.text));
  const keyLine = inner[start];
  if (!keyLine) return null;
  let stop = start + 1;
  let last = keyLine;
  // Continuation lines are indented, or list items written at the left edge; blank lines and
  // comments belong to the value only when a continuation line follows them.
  for (const [index, line] of inner.entries()) {
    if (index <= start || line.text.trim() === '' || /^\s*#/.test(line.text)) continue;
    if (!/^(\s|-(\s|$))/.test(line.text)) break;
    stop = index + 1;
    last = line;
  }
  return { start, stop, keyLine, last };
}

const asLines = (texts: string[], eol: string): Line[] => texts.map((text) => ({ text, eol }));

function rebuild(fm: WithFrontmatter, inner: Line[]): string {
  return join([fm.opening, ...inner, ...fm.lines.slice(fm.end)]);
}

/** The whole note when it has no frontmatter. */
export function bodyOf(raw: string): string {
  const fm = frontmatterOf(raw);
  return fm.inner === null ? raw : join(fm.lines.slice(fm.end + 1));
}

/** The frontmatter is kept byte for byte. */
export function withBody(raw: string, body: string): string {
  const fm = frontmatterOf(raw);
  if (fm.inner === null) return body;
  const { closing } = fm;
  // A closing line with no break after it was the note's last line: a body now follows it.
  const end = closing.eol === '' && body !== '' ? { ...closing, eol: fm.eol } : closing;
  return join([...fm.lines.slice(0, fm.end), end]) + body;
}

export interface EditableBody {
  body: string;
  version: string;
}

/** Null removes a property; everything else is left as it was. */
export function setProperties(raw: string, changes: PropertyChanges): string {
  const fm = frontmatterOf(raw);
  if (fm.inner === null) {
    const added = Object.entries(changes).filter((entry): entry is [string, PropertyValue] => entry[1] !== null);
    if (added.length === 0) return raw;
    const lines = added.flatMap(([key, value]) => propertyLines(key, value));
    return join(asLines(['---', ...lines, '---'], fm.eol)) + raw;
  }
  const inner = [...fm.inner];
  for (const [key, value] of Object.entries(changes)) {
    const found = locate(inner, key);
    const eol = found ? found.keyLine.eol : fm.eol;
    const replacement = value === null ? [] : asLines(propertyLines(key, value), eol);
    if (found) inner.splice(found.start, found.stop - found.start, ...replacement);
    else inner.push(...replacement);
  }
  return rebuild(fm, inner);
}

/**
 * The note with a property copied from another note as written there, its continuation lines and
 * comments included, under `name` (the source's own spelling by default): it replaces the note's own
 * lines for that name, or goes at the end of its frontmatter. Nothing is read back and rewritten.
 */
export function withPropertyFrom(
  raw: string,
  { source, key, name = key }: { source: string; key: string; name?: string },
): string {
  const from = frontmatterOf(source);
  const found = from.inner ? locate(from.inner, key) : null;
  if (!from.inner || !found) return raw;
  const fm = frontmatterOf(raw);
  const block = [
    { text: renamed(found.keyLine.text, key, name), eol: fm.eol },
    ...from.inner.slice(found.start + 1, found.stop).map((line) => ({ text: line.text, eol: fm.eol })),
  ];
  if (fm.inner === null) return join([...asLines(['---'], fm.eol), ...block, ...asLines(['---'], fm.eol)]) + raw;
  const inner = [...fm.inner];
  const own = locate(inner, name);
  if (own) inner.splice(own.start, own.stop - own.start, ...block);
  else inner.push(...block);
  return rebuild(fm, inner);
}

/** The value and comment are left as written. */
function renamed(keyLine: string, key: string, name: string): string {
  if (key === name) return keyLine;
  const escaped = escapeRegExp(key);
  return keyLine.replace(new RegExp(`^(?:${escaped}|"${escaped}"|'${escaped}')`), name);
}

/** The items already there are left as written. */
export function appendListItem(raw: string, key: string, item: PropertyValue): string {
  const fm = frontmatterOf(raw);
  const found = fm.inner ? locate(fm.inner, key) : null;
  if (!fm.inner || !found) return setProperties(raw, { [key]: [item] });
  const inner = [...fm.inner];
  const emptyValue = /:\s*(#.*)?$/.test(found.keyLine.text);
  const firstItem = inner.slice(found.start + 1, found.stop).find((line) => /^\s*-(\s|$)/.test(line.text));
  if (emptyValue && firstItem) {
    const indent = /^(\s*)-/.exec(firstItem.text)?.[1] ?? '  ';
    inner.splice(found.stop, 0, { text: `${indent}- ${yamlScalar(item)}`, eol: found.last.eol || fm.eol });
    return rebuild(fm, inner);
  }
  return setProperties(raw, { [key]: [...asList(parseProperties(raw)?.[key]), item] });
}

const canonical = (properties: Properties) =>
  JSON.stringify(
    Object.keys(properties)
      .toSorted()
      .map((key) => [key, properties[key]]),
  );
const sameValue = (actual: PropertyValue | null | undefined, expected: PropertyValue | null | undefined) =>
  JSON.stringify(actual ?? null) === JSON.stringify(expected ?? null);

/** A body's new text (ADR 0015). */
export interface BodyChange {
  text: string;
  /** Throws a BodyConflictError when the body of the note `raw` is not the one the user started from. */
  checkReplaced: (path: string, raw: string) => void;
}

export interface TaskUpdate {
  set: PropertyChanges;
  /** The values the user saw for the properties they change, one for each of them; null for one the note did not have. */
  expect: PropertyChanges;
  body?: BodyChange | undefined;
  /** When the change happens, to date a new status in `history`; now by default. */
  at?: Date;
}

type DatedUpdate = TaskUpdate & { at: Date };

/** The note with the update made, checked against what the user saw, then read back. */
function updatedNote(path: string, raw: string, update: DatedUpdate): string {
  const current = parseProperties(raw);
  if (current === null) throw new UnreadablePropertiesError(path);
  if (Object.entries(update.expect).some(([key, value]) => !sameValue(current[key], value))) {
    throw new PropertyConflictError(path, current);
  }
  update.body?.checkReplaced(path, raw);

  const changed = withChangedProperties(raw, current, update);
  const updated = update.body ? withBody(changed.body, update.body.text) : changed.body;

  // The checks that keep a rewrite honest: the note must read back as exactly what was asked.
  if (update.body && bodyOf(updated) !== update.body.text) throw new BodyReadsAsPropertiesError(path);
  const written = parseProperties(updated);
  if (written === null || canonical(written) !== canonical(changed.expected)) throw new PropertyWriteError(path);
  return updated;
}

/** A new status is dated in `history`; `expected` is what the note must then read back as. */
function withChangedProperties(
  raw: string,
  current: Properties,
  update: DatedUpdate,
): { body: string; expected: Properties } {
  let body = setProperties(raw, update.set);
  const expected: Properties = { ...current };
  for (const [key, value] of Object.entries(update.set)) {
    if (value === null) delete expected[key];
    else expected[key] = value;
  }
  const status = update.set.status;
  if (typeof status === 'string' && status.trim() !== statusText(current.status)) {
    const entry = `${formatDate(update.at, 'YYYY-MM-DD')} ${status.trim()}`;
    body = appendListItem(body, 'history', entry);
    expected.history = [...asList(current.history), entry];
  }
  return { body, expected };
}

/**
 * Sets a task's properties, only if the ones the user saw are unchanged, and replaces its body in the
 * same write when one is given, only if the body is still the one the user read (ADR 0015). A new
 * status is also dated at the end of the task's `history` list.
 */
export async function updateTask(
  vault: Pick<VaultAccess, 'changeNote'>,
  path: string,
  update: TaskUpdate,
): Promise<void> {
  const unchecked = Object.keys(update.set).filter((key) => !(key in update.expect));
  if (unchecked.length > 0) throw new UnexpectedChangeError(unchecked);
  const dated: DatedUpdate = { ...update, at: update.at ?? new Date() };
  await vault.changeNote(path, (raw) => updatedNote(path, raw, dated));
}

/** A status as the board shows it: trimmed, a number as text. */
function statusText(value: PropertyValue | undefined): string {
  if (typeof value === 'number') return String(value);
  return typeof value === 'string' ? value.trim() : '';
}

function asList(value: PropertyValue | undefined): PropertyValue[] {
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}
