import type { StatusColor } from '@/settings/config-values';

/** The token behind each colour a project note may give its columns (ADR 0020). */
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
