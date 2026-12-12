import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

/** The kinds of property the task card edits, as Obsidian names them. */
export const PROPERTY_KINDS = ['text', 'number', 'date', 'checkbox', 'list'] as const;
export type PropertyKind = (typeof PROPERTY_KINDS)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
/** The names the server accepts: YAML reads them back as written (see `PATCH /api/tasks`). */
const NAME = /^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u;

export const isPropertyName = (name: string) => NAME.test(name);

export function kindOf(value: PropertyValue): PropertyKind {
  if (Array.isArray(value)) return 'list';
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number') return 'number';
  return DATE.test(value) ? 'date' : 'text';
}

/** A list item as text; an unquoted `[[link]]`, which YAML reads as a list holding the link's name, as the link it was. */
function itemText(item: PropertyValue): string {
  if (!Array.isArray(item)) return String(item);
  return item.length === 1 && typeof item[0] === 'string' ? `[[${item[0]}]]` : JSON.stringify(item);
}

/** What a property's field shows: a checkbox's state, else text (a list one item per line). */
export function toInput(value: PropertyValue, kind: PropertyKind): string | boolean {
  if (kind === 'checkbox') return value === true;
  if (Array.isArray(value)) return value.map(itemText).join('\n');
  return String(value);
}

/** A field's input as a property value; null removes the property, since an empty one reads as none. */
export function fromInput(
  kind: PropertyKind,
  input: string | boolean,
): { ok: true; value: PropertyValue | null } | { ok: false } {
  if (kind === 'checkbox') return { ok: true, value: input === true };
  const text = String(input);
  if (!text.trim()) return { ok: true, value: null };
  if (kind === 'list')
    return {
      ok: true,
      value: text
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean),
    };
  if (kind === 'number') {
    const number = Number(text.trim());
    return Number.isFinite(number) ? { ok: true, value: number } : { ok: false };
  }
  if (kind === 'date') return DATE.test(text.trim()) ? { ok: true, value: text.trim() } : { ok: false };
  return { ok: true, value: text };
}

const same = (before: PropertyValue | null | undefined, after: PropertyValue | null | undefined) =>
  JSON.stringify(before ?? null) === JSON.stringify(after ?? null);

/** The changes from one set of properties to another, each with the value the user saw; null when nothing changed. */
export function changedProperties(
  before: Properties,
  after: Record<string, PropertyValue | null>,
): { set: Record<string, PropertyValue | null>; expect: Record<string, PropertyValue | null> } | null {
  const set: Record<string, PropertyValue | null> = {};
  const expect: Record<string, PropertyValue | null> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const next = after[key] ?? null;
    if (same(before[key], next)) continue;
    set[key] = next;
    expect[key] = before[key] ?? null;
  }
  return Object.keys(set).length > 0 ? { set, expect } : null;
}
