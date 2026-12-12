/** Colours follow an order, never names: the app knows no specific vault. */
const PALETTE = [1, 2, 3, 4, 5, 6, 7].map((n) => `var(--color-drawer-${n})`);

/** A drawer's colour from its place among the drawers. */
export function drawerColor(drawerIds: (string | null)[], drawerId: string | null): string {
  return drawerId === null ? 'var(--color-line)' : positionColor(drawerIds, drawerId);
}

/** An item's colour from its place in a list (a project's statuses), the line colour when it is not there. */
export function positionColor(items: (string | null)[], item: string): string {
  const i = items.indexOf(item);
  return i === -1 ? 'var(--color-line)' : PALETTE[i % PALETTE.length];
}
