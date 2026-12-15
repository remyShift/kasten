/**
 * The header's tabs as the config orders and hides them (ADR 0032). Pure and free of the schema, so
 * the header and the settings page share it.
 */

/** The site's own sections, in the order the header shows them when the config names none. */
export const SECTION_TABS = ['desk', 'drawer', 'corkboard', 'projects', 'archivist', 'registers'] as const;

export type SectionTab = (typeof SECTION_TABS)[number];

export interface TabsLayout {
  order: string[];
  hidden: string[];
}

/** By folder rather than label or position: renaming a tab or unpinning another keeps its place. */
export const pinnedTabId = (folder: string) =>
  `pinned:${folder
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .normalize('NFC')}`;

export const pluginTabId = (id: string) => `plugin:${id}`;

/**
 * The tabs the order names first, in its order, then the others in their own order, so a tab added
 * since the order was saved comes last and shown. An id no tab has any more is skipped; tabs sharing
 * an id (one folder pinned twice) stay together at its place.
 */
export function arrangedTabs<T extends { id: string }>(tabs: T[], layout: TabsLayout): (T & { hidden: boolean })[] {
  const rank = new Map<string, number>();
  for (const id of layout.order) if (!rank.has(id)) rank.set(id, rank.size);
  const hidden = new Set(layout.hidden);
  const named = tabs
    .filter(({ id }) => rank.has(id))
    .toSorted((first, second) => rankOf(rank, first.id) - rankOf(rank, second.id));
  const others = tabs.filter(({ id }) => !rank.has(id));
  return [...named, ...others].map((tab) => ({ ...tab, hidden: hidden.has(tab.id) }));
}

const rankOf = (rank: Map<string, number>, id: string) => rank.get(id) ?? rank.size;
