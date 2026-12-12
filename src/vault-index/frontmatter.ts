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

/** The frontmatter properties of a note, none without frontmatter, or null when its frontmatter is not valid YAML. */
export function parseProperties(raw: string): Properties | null {
  let frontmatter: Record<string, unknown>;
  try {
    // A fresh options object: gray-matter caches results by input otherwise, and shares the parsed objects.
    frontmatter = matter(raw, {}).data;
  } catch {
    return null;
  }
  const properties: Properties = {};
  for (const [key, value] of Object.entries(frontmatter ?? {})) {
    const property = toValue(value);
    if (property !== undefined) properties[key] = property;
  }
  return properties;
}

/** The frontmatter properties of a note; none when it has no frontmatter or one that is not valid YAML. */
export function readProperties(raw: string): Properties {
  return parseProperties(raw) ?? {};
}
