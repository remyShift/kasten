import { parseProperties, splitNote, type PropertyValue } from '@/vault-index/frontmatter';
import { bodyOf, setProperties, withBody, withPropertyFrom } from './properties';

export const nameKey = (name: string) => name.normalize('NFC').toLowerCase();

export function mergeTemplates(general: string, own: string): string {
  const ownNames = new Map(Object.keys(splitNote(own).frontmatter ?? {}).map((name) => [nameKey(name), name]));
  const ownValues = parseProperties(own) ?? {};
  const sharedValues = parseProperties(general) ?? {};
  let merged = own;
  for (const key of Object.keys(splitNote(general).frontmatter ?? {})) {
    const twin = ownNames.get(nameKey(key));
    const shared = { source: general, key, name: twin ?? key, value: sharedValues[key] };
    merged = completed(merged, shared, twin === undefined ? null : ownValues[twin]);
  }
  return bodyOf(own).trim() === '' ? withBody(merged, bodyOf(general)) : merged;
}

function completed(
  note: string,
  shared: { source: string; key: string; name: string; value: PropertyValue | undefined },
  mine: PropertyValue | undefined | null,
): string {
  const copied = () => withPropertyFrom(note, shared);
  if (mine === null) return copied();
  if (mine === undefined) return shared.value === undefined ? note : copied();
  if (Array.isArray(shared.value) && Array.isArray(mine))
    return setProperties(note, { [shared.name]: joined(shared.value, mine) });
  return note;
}

function joined(first: PropertyValue[], second: PropertyValue[]): PropertyValue[] {
  const seen = new Set<string>();
  return [...first, ...second].filter((item) => {
    const key = JSON.stringify(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
