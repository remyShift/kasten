import { STATUS_COLORS, type StatusColor } from '@/settings/config-values';
import type { PropertyValue } from './frontmatter';

const isStatusColor = (value: string): value is StatusColor => (STATUS_COLORS as readonly string[]).includes(value);

export function columnColorsOf(value: PropertyValue | undefined): Record<string, StatusColor> {
  if (!Array.isArray(value)) return {};
  const colors: Record<string, StatusColor> = {};
  for (const item of value) {
    const read = readItem(item);
    if (read) colors[read.status] = read.color;
  }
  return colors;
}

export function unreadColorItems(value: PropertyValue | null | undefined): PropertyValue[] {
  if (value === null || value === undefined) return [];
  if (!Array.isArray(value)) return [value];
  return value.filter((item) => readItem(item) === null);
}

export function columnColorEntries(columns: string[], colors: Record<string, StatusColor>): string[] {
  return columns.filter((column) => Object.hasOwn(colors, column)).map((column) => `${column}: ${colors[column]}`);
}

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
