import { formatDate, isDateIn, ISO_NOTATION, isoDate, parseDate, type DateNotation } from '@/shared/dates';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

/** As Obsidian names them. */
export const PROPERTY_KINDS = ['text', 'number', 'date', 'checkbox', 'list'] as const;
export type PropertyKind = (typeof PROPERTY_KINDS)[number];

/** The names the server accepts: YAML reads them back as written (see `PATCH /api/tasks`). */
const NAME = /^[\p{L}_](?:[\p{L}\p{N} _.-]{0,98}[\p{L}\p{N}_.-])?$/u;

export const isPropertyName = (name: string) => NAME.test(name);

/** How a date is written: as `YYYY-MM-DD` or as the vault writes its own; null for any other text. */
export function notationOf(value: PropertyValue, vault: DateNotation): DateNotation | null {
  if (typeof value !== 'string') return null;
  return [ISO_NOTATION, vault].find((notation) => isDateIn(value, notation)) ?? null;
}

export function kindOf(value: PropertyValue, vault: DateNotation): PropertyKind {
  if (Array.isArray(value)) return 'list';
  if (typeof value === 'boolean') return 'checkbox';
  if (typeof value === 'number') return 'number';
  return notationOf(value, vault) ? 'date' : 'text';
}

/** An unquoted `[[link]]`, which YAML reads as a list holding the link's name, shows as the link it was. */
function itemText(item: PropertyValue): string {
  if (!Array.isArray(item)) return String(item);
  return item.length === 1 && typeof item[0] === 'string' ? `[[${item[0]}]]` : JSON.stringify(item);
}

/** A date goes in as `YYYY-MM-DD`, the only one a browser's date field takes. */
export function toInput(value: PropertyValue, kind: PropertyKind, vault: DateNotation): string | boolean {
  if (kind === 'checkbox') return value === true;
  if (kind === 'date') return isoOf(String(value), notationOf(value, vault) ?? vault);
  if (Array.isArray(value)) return value.map(itemText).join('\n');
  return String(value);
}

function isoOf(text: string, { format, locale }: DateNotation): string {
  const date = parseDate(text, format, locale);
  return date ? isoDate(date) : text;
}

type Parsed = { ok: true; value: PropertyValue | null } | { ok: false };

/** Null removes the property: an empty one reads as none. A date is written in `notation`. */
export function fromInput(kind: PropertyKind, input: string | boolean, notation: DateNotation): Parsed {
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
  if (kind === 'date') return writtenDate(text.trim(), notation);
  return { ok: true, value: text };
}

/** Refused when it would not read back as the same day, a year of two digits in another century for instance. */
function writtenDate(iso: string, notation: DateNotation): Parsed {
  const date = parseDate(iso, ISO_NOTATION.format);
  if (!date) return { ok: false };
  const value = formatDate(date, notation.format, notation.locale);
  return isoOf(value, notation) === iso ? { ok: true, value } : { ok: false };
}

const same = (before: PropertyValue | null | undefined, after: PropertyValue | null | undefined) =>
  JSON.stringify(before ?? null) === JSON.stringify(after ?? null);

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
