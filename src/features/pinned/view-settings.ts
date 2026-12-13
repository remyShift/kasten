import { PINNED_VIEWS, type PinnedView, type StatusColor } from '@/settings/config-values';
import { columnColorsOf } from '@/vault-index/column-colors';
import type { Properties, PropertyValue } from '@/vault-index/frontmatter';

/** How a pinned tab's views read its folder, as its project note says (ADR 0021). */
export interface PinnedViewSettings {
  /** The view the tab opens on. */
  view: PinnedView;
  /** Days a task may stay in a status before it is due for a follow-up, by status. */
  followUp: Record<string, number>;
  /** The colour of a status, by status; a status left out takes its position's colour. */
  colors: Record<string, StatusColor>;
}

const DEFAULT_VIEW: PinnedView = 'arrivals';
const isPinnedView = (value: PropertyValue | undefined): value is PinnedView =>
  typeof value === 'string' && (PINNED_VIEWS as readonly string[]).includes(value);

/**
 * The view settings in a project note's properties: `view`, `followUp` (`Status: days` items) and
 * `colors` (`Status: colour` items, ADR 0020). What does not read is left out; the note is the
 * user's, so it is never refused.
 */
export function pinnedViewSettings(properties: Properties | undefined): PinnedViewSettings {
  return {
    view: isPinnedView(properties?.view) ? properties.view : DEFAULT_VIEW,
    followUp: followUpOf(properties?.followUp),
    colors: columnColorsOf(properties?.colors),
  };
}

/** Each `Status: days` item of a list, split at its last colon; days are a whole number above zero. */
function followUpOf(value: PropertyValue | undefined): Record<string, number> {
  if (!Array.isArray(value)) return {};
  const followUp: Record<string, number> = {};
  for (const item of value) {
    if (typeof item !== 'string') continue;
    const colon = item.lastIndexOf(':');
    const status = item.slice(0, Math.max(colon, 0)).trim();
    const days = item.slice(colon + 1).trim();
    if (colon > 0 && status && /^\d+$/.test(days) && Number(days) > 0) followUp[status] = Number(days);
  }
  return followUp;
}
