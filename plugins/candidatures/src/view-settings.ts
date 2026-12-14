import { columnColorsOf, type StatusColor } from './colors';
import type { Properties, PropertyValue } from './vault-types';

export const PINNED_VIEWS = ['arrivals', 'history', 'followUps'] as const;
export type PinnedView = (typeof PINNED_VIEWS)[number];

/** Read from the project note (ADR 0021). */
export interface PinnedViewSettings {
  view: PinnedView;
  followUp: Record<string, number>;
  /** A status left out takes its position's colour. */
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

/** `Status: days` items, split at the last colon so a status may hold one. */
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
