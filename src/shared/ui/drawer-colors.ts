/** Drawer colours follow the drawers' order, never their names: the app knows no specific vault. */
const PALETTE = [1, 2, 3, 4, 5, 6, 7].map((n) => `var(--color-drawer-${n})`);

export function drawerColor(drawerIds: (string | null)[], drawerId: string | null): string {
  const i = drawerId === null ? -1 : drawerIds.indexOf(drawerId);
  return i === -1 ? 'var(--color-line)' : PALETTE[i % PALETTE.length];
}
