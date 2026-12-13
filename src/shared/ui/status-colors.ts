import type { StatusColor } from '@/settings/config-values';
import { positionColor } from '@/shared/ui/drawer-colors';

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

/** The colour token a status takes when the config picks this colour for it. */
export const statusColorToken = (color: StatusColor) => STATUS_COLOR_TOKENS[color];

/** A status's colour among the columns', the line colour for a status outside them. */
export function colorOf(colors: Record<string, string>, status: string): string {
  return Object.hasOwn(colors, status) ? colors[status] : 'var(--color-line)';
}

/** Each column's colour: the one the tab picks for it, else the colour of its position. */
export function statusColors(columns: string[], picked: Record<string, StatusColor>): Record<string, string> {
  return Object.fromEntries(
    columns.map((status) => {
      const color = Object.hasOwn(picked, status) ? picked[status] : undefined;
      return [status, color ? STATUS_COLOR_TOKENS[color] : positionColor(columns, status)];
    }),
  );
}
