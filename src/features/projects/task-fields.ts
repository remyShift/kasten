import type { DateNotation } from '@/shared/dates';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';
import { changedProperties, fromInput, kindOf, notationOf, toInput, type PropertyKind } from './property-types';

export const APART = new Set(['status', 'history']);

export interface Field {
  key: string;
  kind: PropertyKind;
  input: string | boolean;
  notation: DateNotation;
  value?: PropertyValue;
  initial?: string | boolean;
}

export const fieldsOf = (properties: Properties, vault: DateNotation): Field[] =>
  Object.entries(properties)
    .filter(([key]) => !APART.has(key))
    .map(([key, value]) => {
      const kind = kindOf(value, vault);
      const input = toInput(value, kind, vault);
      return { key, kind, input, notation: notationOf(value, vault) ?? vault, value, initial: input };
    });

export function statusOf(properties: Properties): string {
  const status = properties.status;
  if (typeof status === 'number') return String(status);
  return typeof status === 'string' ? status.trim() : '';
}

type FieldChanges = { changes: NonNullable<ReturnType<typeof changedProperties>> | null } | { invalid: string };

export function changesOf(fields: Field[], status: string, seen: Properties): FieldChanges {
  const after: Record<string, PropertyValue | null> = {};
  for (const field of fields) {
    // A list of numbers or a hand-written link reads back otherwise from its text: only a field the user edited is parsed.
    if (field.value !== undefined && field.input === field.initial) {
      after[field.key] = field.value;
      continue;
    }
    const parsed = fromInput(field.kind, field.input, field.notation);
    if (!parsed.ok) return { invalid: field.key };
    after[field.key] = parsed.value;
  }
  after.status = status === statusOf(seen) ? (seen.status ?? null) : status;
  const before = Object.fromEntries(Object.entries(seen).filter(([key]) => key !== 'history'));
  return { changes: changedProperties(before, after) };
}
