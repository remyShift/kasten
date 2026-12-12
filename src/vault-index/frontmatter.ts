import matter from 'gray-matter';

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

/** The frontmatter properties of a note, none without frontmatter, or null when its frontmatter cannot be read as properties. */
export function parseProperties(raw: string): Properties | null {
  const { frontmatter } = splitNote(raw);
  return frontmatter === null ? null : propertiesOf(frontmatter);
}

/** Frontmatter values, as `splitNote` gives them, turned into properties as Obsidian shows them. */
export function propertiesOf(frontmatter: Record<string, unknown>): Properties {
  const properties: Properties = {};
  for (const [key, value] of Object.entries(frontmatter)) {
    const property = toValue(value);
    if (property !== undefined) properties[key] = property;
  }
  return properties;
}

/** The frontmatter properties of a note; none when it has no frontmatter or one that is not valid YAML. */
export function readProperties(raw: string): Properties {
  return parseProperties(raw) ?? {};
}

export interface NoteParts {
  /** The frontmatter's values as parsed; null when it is not valid YAML, or is a lone value or a list rather than properties. */
  frontmatter: Record<string, unknown> | null;
  /** The note without its frontmatter block, whether that block could be read or not. */
  body: string;
}

const BYTE_ORDER_MARK = /^\uFEFF/;
/**
 * The block Obsidian reads as properties: a first line `---`, up to the next line `---`. Only this block goes to
 * gray-matter, which on a whole note would also read `---json`, run `---js` as code, and take a note opened by a
 * rule and never closed as nothing but frontmatter.
 */
const FRONTMATTER_BLOCK = /^---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;

/** A note split into its frontmatter and its body; never throws, whatever the frontmatter holds. */
export function splitNote(raw: string): NoteParts {
  const text = raw.replace(BYTE_ORDER_MARK, '');
  const block = FRONTMATTER_BLOCK.exec(text)?.[0];
  if (!block) return { frontmatter: {}, body: text };
  return { frontmatter: readFrontmatter(block), body: text.slice(block.length) };
}

function readFrontmatter(block: string): Record<string, unknown> | null {
  try {
    // A fresh options object: without one, gray-matter caches results by input, shares the parsed objects,
    // and after a failure hands back the whole note, frontmatter included, as if it had none.
    const parsed = matter(block, {});
    // gray-matter ends the block at the first line that only starts with `---`: anything left means it stopped short.
    return parsed.content.trim() === '' ? asProperties(parsed.data) : null;
  } catch {
    return null;
  }
}

/** Parsed YAML as properties: a mapping is, an empty value holds none, a lone value or a list cannot be read as any. */
function asProperties(parsed: unknown): Record<string, unknown> | null {
  if (parsed === null || parsed === undefined) return {};
  return isMapping(parsed) ? parsed : null;
}

function isMapping(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}
