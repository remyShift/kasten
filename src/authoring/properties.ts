import { readProperties, type Properties, type PropertyValue } from '@/vault-index/frontmatter';
import { readForEdit, updateNote } from './writer';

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

const RESERVED = /^(true|false|yes|no|on|off|y|n|null|~)$/i;
const NUMBER = /^[-+]?(\d[\d_]*(\.\d*)?|\.\d+)([eE][-+]?\d+)?$|^0x[0-9a-f]+$|^0o[0-7]+$|^[-+]?\.(inf|nan)$/i;

/** A text as YAML reads it back: plain when it is unambiguous, double-quoted otherwise. */
function yamlText(value: string): string {
  const ambiguous =
    value === '' ||
    value !== value.trim() ||
    RESERVED.test(value) ||
    NUMBER.test(value) ||
    /^[[\]{}#&*!|>'"%@`,]/.test(value) ||
    /^[-?:](\s|$)/.test(value) ||
    /:(\s|$)|\s#|[\n\r\t]/.test(value);
  return ambiguous ? JSON.stringify(value) : value;
}

const yamlScalar = (value: PropertyValue): string =>
  typeof value === 'string' ? yamlText(value) : Array.isArray(value) ? JSON.stringify(value) : String(value);

function propertyLines(key: string, value: PropertyValue): string[] {
  if (!Array.isArray(value)) return [`${key}: ${yamlScalar(value)}`];
  if (value.length === 0) return [`${key}: []`];
  return [`${key}:`, ...value.map((item) => `  - ${yamlScalar(item)}`)];
}

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The note with these properties set (null removes one), everything else left as it was. */
export function setProperties(raw: string, changes: PropertyChanges): string {
  const bom = raw.startsWith('﻿') ? '﻿' : '';
  const text = raw.slice(bom.length);
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(eol);

  const end = lines[0] === '---' ? lines.findIndex((line, i) => i > 0 && line.trimEnd() === '---') : -1;
  const frontmatter = end === -1 ? [] : lines.slice(1, end);
  const rest = end === -1 ? text : lines.slice(end + 1).join(eol);

  for (const [key, value] of Object.entries(changes)) {
    const keyLine = new RegExp(`^${escapeRegExp(key)}\\s*:`);
    const start = frontmatter.findIndex((line) => keyLine.test(line));
    const replacement = value === null ? [] : propertyLines(key, value);
    if (start === -1) {
      frontmatter.push(...replacement);
      continue;
    }
    let stop = start + 1;
    // A value's continuation lines are indented, or list items written at the left edge.
    while (stop < frontmatter.length && /^(\s|-(\s|$))/.test(frontmatter[stop]) && frontmatter[stop].trim() !== '') stop++;
    frontmatter.splice(start, stop - start, ...replacement);
  }

  return `${bom}---${eol}${frontmatter.map((line) => `${line}${eol}`).join('')}---${eol}${rest}`;
}

const sameValue = (a: PropertyValue | null | undefined, b: PropertyValue | null | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const day = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const asList = (value: PropertyValue | undefined): PropertyValue[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

export interface TaskUpdate {
  set: PropertyChanges;
  /** The values the user saw for the properties they change; null for one the note did not have. */
  expect: PropertyChanges;
}

/**
 * Sets a task's properties, only if the ones the user saw are unchanged, through the single writer.
 * A new status is also dated at the end of the task's `history` list.
 */
export async function updateTask(vaultDir: string, relativePath: string, update: TaskUpdate, now = new Date()): Promise<{ version: string }> {
  const note = await readForEdit(vaultDir, relativePath);
  const current = readProperties(note.body);
  if (Object.entries(update.expect).some(([key, value]) => !sameValue(current[key], value))) {
    throw new PropertyConflictError(relativePath, current);
  }
  const changes: PropertyChanges = { ...update.set };
  const status = update.set.status;
  if (typeof status === 'string' && status !== current.status) {
    changes.history = [...asList(current.history), `${day(now)} ${status}`];
  }
  return updateNote(vaultDir, relativePath, setProperties(note.body, changes), note.version);
}
