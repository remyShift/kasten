import { readYaml } from './yaml';

/** A note property as Obsidian shows it: text (dates included, as written), a number, a checkbox or a list. */
export type PropertyValue = string | number | boolean | PropertyValue[];
export type Properties = Record<string, PropertyValue>;

const DATE_LENGTH = 'YYYY-MM-DD'.length;
const DATE_TIME_LENGTH = 'YYYY-MM-DDTHH:mm:ss'.length;

/** A YAML date comes back as a Date at UTC midnight; a timestamp keeps its time, without milliseconds or zone. */
function dateText(date: Date): string {
  const iso = date.toISOString();
  return iso.endsWith('T00:00:00.000Z') ? iso.slice(0, DATE_LENGTH) : iso.slice(0, DATE_TIME_LENGTH);
}

function toValue(value: unknown): PropertyValue | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  if (value instanceof Date) return dateText(value);
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map(toValue).filter((item): item is PropertyValue => item !== undefined);
  return JSON.stringify(value);
}

/** None without frontmatter; null when its frontmatter cannot be read as properties. */
export function parseProperties(raw: string): Properties | null {
  const { frontmatter } = splitNote(raw);
  return frontmatter === null ? null : propertiesOf(frontmatter);
}

export function propertiesOf(frontmatter: Record<string, unknown>): Properties {
  const properties: Properties = {};
  for (const [key, value] of Object.entries(frontmatter)) {
    const property = toValue(value);
    if (property !== undefined) properties[key] = property;
  }
  return properties;
}

/** None when the note has no frontmatter or one that is not valid YAML. */
export function readProperties(raw: string): Properties {
  return parseProperties(raw) ?? {};
}

export interface NoteParts {
  /**
   * The frontmatter's values as parsed; null when it is not valid YAML, is a lone value or a list rather than
   * properties, or has a value that holds itself.
   */
  frontmatter: Record<string, unknown> | null;
  /** The note without its frontmatter block, whether that block could be read or not. */
  body: string;
}

const BYTE_ORDER_MARK = /^\uFEFF/;
/** The block Obsidian reads as properties, its YAML captured: a first line `---`, up to the next line `---`. */
const FRONTMATTER_BLOCK = /^---([ \t]*(?:\r?\n[\s\S]*?)?)\r?\n---[ \t]*(?:\r?\n|$)/;

/** Never throws, whatever the frontmatter holds. */
export function splitNote(raw: string): NoteParts {
  const text = raw.replace(BYTE_ORDER_MARK, '');
  const [block, yaml] = FRONTMATTER_BLOCK.exec(text) ?? [];
  if (block === undefined || yaml === undefined) return { frontmatter: {}, body: text };
  return { frontmatter: readFrontmatter(yaml), body: text.slice(block.length) };
}

function readFrontmatter(yaml: string): Record<string, unknown> | null {
  // A line that only starts with `---` reads as the end of the block for some, as the rest of a value for YAML.
  if (yaml.includes('\n---')) return null;
  try {
    const parsed = readYaml(yaml);
    return holdsItself(parsed) ? null : asProperties(parsed);
  } catch {
    return null;
  }
}

function asProperties(parsed: unknown): Record<string, unknown> | null {
  if (parsed === null || parsed === undefined) return {};
  return isMapping(parsed) ? parsed : null;
}

/** Valid YAML, through an alias inside its own anchor (`a: &a [*a]`), but with no end to walk or write. */
function holdsItself(value: unknown, holders: ReadonlySet<unknown> = new Set()): boolean {
  if (typeof value !== 'object' || value === null) return false;
  if (holders.has(value)) return true;
  const within = new Set(holders).add(value);
  return Object.values(value).some((held) => holdsItself(held, within));
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}
