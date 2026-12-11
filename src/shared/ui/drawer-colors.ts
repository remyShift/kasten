/** Drawer colours follow the drawers' order, never their names: the app knows no specific vault. */
const PALETTE = ['var(--accent)', '#2f5fa8', '#3c8c5a', '#7650b8', '#8a8378', '#b5832a', '#2a8a8a'];

export function drawerColor(drawerIds: (string | null)[], drawerId: string | null): string {
  const i = drawerId === null ? -1 : drawerIds.indexOf(drawerId);
  return i === -1 ? 'var(--line)' : PALETTE[i % PALETTE.length];
}
