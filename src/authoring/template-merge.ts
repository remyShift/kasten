import { parseProperties, splitNote, type PropertyValue } from '@/vault-index/frontmatter';
import { bodyOf, setProperties, withBody, withEmptyProperty } from './properties';

/** Two property names Obsidian would show side by side as one: same letters, whatever their case. */
const nameKey = (name: string) => name.normalize('NFC').toLowerCase();

/**
 * A project's task template completed by the projects' one, both already rendered (ADR 0014): a
 * property only the projects' template has is added, empty or not; one both have keeps the
 * project's value, unless that is empty; two lists are joined, each item once. The project's body
 * wins when it has one. The project's template is otherwise kept as written.
 */
export function mergeTemplates(projects: string, own: string): string {
  const ownNames = new Map(Object.keys(splitNote(own).frontmatter ?? {}).map((name) => [nameKey(name), name]));
  const ownValues = parseProperties(own) ?? {};
  const sharedValues = parseProperties(projects) ?? {};
  let merged = own;
  for (const name of Object.keys(splitNote(projects).frontmatter ?? {})) {
    const twin = ownNames.get(nameKey(name));
    merged = completed(merged, { name: twin ?? name, value: sharedValues[name] }, twin && ownValues[twin]);
  }
  return bodyOf(own).trim() === '' ? withBody(merged, bodyOf(projects)) : merged;
}

/** The note with one property of the projects' template merged into its own, `mine` its own value. */
function completed(
  note: string,
  shared: { name: string; value: PropertyValue | undefined },
  mine: PropertyValue | undefined,
): string {
  if (shared.value === undefined) return withEmptyProperty(note, shared.name);
  if (mine === undefined) return setProperties(note, { [shared.name]: shared.value });
  if (Array.isArray(shared.value) && Array.isArray(mine))
    return setProperties(note, { [shared.name]: joined(shared.value, mine) });
  return note;
}

/** Two lists as one, the first one's items first, each item once. */
function joined(first: PropertyValue[], second: PropertyValue[]): PropertyValue[] {
  const seen = new Set<string>();
  return [...first, ...second].filter((item) => {
    const key = JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
