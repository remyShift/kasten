import type { StatusColor } from '@/settings/config-values';
import { positionColor } from '@/shared/ui/drawer-colors';
import { ownValue } from '@/shared/own-value';

/** The token behind each colour a pinned project may give a status, or a project its columns (ADR 0016, 0020). */
const STATUS_COLOR_TOKENS: Record<StatusColor, string> = {
  orange: 'var(--color-drawer-1)',
  blue: 'var(--color-drawer-2)',
  green: 'var(--color-drawer-3)',
  purple: 'var(--color-drawer-4)',
  grey: 'var(--color-drawer-5)',
  ochre: 'var(--color-drawer-6)',
  teal: 'var(--color-drawer-7)',
  red: 'var(--color-alarm)',
};

export const statusColorToken = (color: StatusColor) => STATUS_COLOR_TOKENS[color];

export function colorOf(colors: Record<string, string>, status: string): string {
  return ownValue(colors, status) ?? 'var(--color-line)';
}

export function statusColors(columns: string[], picked: Record<string, StatusColor>): Record<string, string> {
  return Object.fromEntries(
    columns.map((status) => {
      const color = Object.hasOwn(picked, status) ? picked[status] : undefined;
      return [status, color ? STATUS_COLOR_TOKENS[color] : positionColor(columns, status)];
    }),
  );
}
