import { STATUS_COLORS, type StatusColor } from '@/settings/config-values';
import type { PropertyValue } from './frontmatter';

const isStatusColor = (value: string): value is StatusColor => (STATUS_COLORS as readonly string[]).includes(value);

/**
 * The colour picked for each column, from the project note's `colors` list (ADR 0020): each item is
 * `Status: colour`, split at its last colon. An item that does not read so is left out.
 */
export function columnColorsOf(value: PropertyValue | undefined): Record<string, StatusColor> {
  if (!Array.isArray(value)) return {};
  const colors: Record<string, StatusColor> = {};
  for (const item of value) {
    const read = readItem(item);
    if (read) colors[read.status] = read.color;
  }
  return colors;
}

/**
 * The items of the project note's `colors` that `columnColorsOf` leaves out, as written: a value
 * that is not a list is one such item. A save of the colours keeps them, never seen, never lost.
 */
export function unreadColorItems(value: PropertyValue | null | undefined): PropertyValue[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) return [value];
  return value.filter((item) => readItem(item) === null);
}

/** The `colors` list to write: one item per column that has a colour, in column order. */
export function columnColorEntries(columns: string[], colors: Record<string, StatusColor>): string[] {
  return columns.filter((column) => Object.hasOwn(colors, column)).map((column) => `${column}: ${colors[column]}`);
}

/** An item of `colors` as a status and its colour, or null when it does not read as `Status: colour`. */
function readItem(item: PropertyValue): { status: string; color: StatusColor } | null {
  if (typeof item !== 'string') return null;
  const colon = item.lastIndexOf(':');
  // Kept as written, not composed: column names are, and a colour must find its column.
  const status = item.slice(0, Math.max(colon, 0)).trim();
  const color = item
    .slice(colon + 1)
    .trim()
    .toLowerCase();
  return colon > 0 && status && isStatusColor(color) ? { status, color } : null;
}
