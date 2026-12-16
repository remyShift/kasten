export interface Drawer {
  id: string;
  label: string;
  key: string;
  folder: string;
}

export interface DrawerInput {
  label: string;
  folder: string;
  key?: string | undefined;
}

/** What the settings say about drawers: their list, or one drawer per top-level folder. */
export type DrawerSetting = DrawerInput[] | 'auto';

const keyOf = (label: string) => (label.trim()[0] ?? '?').toUpperCase();

export function toDrawers(inputs: DrawerInput[]): Drawer[] {
  return inputs.map((d) => ({ id: d.folder, label: d.label, key: d.key ?? keyOf(d.label), folder: d.folder }));
}

export function drawersFor(setting: DrawerSetting, paths: string[]): Drawer[] {
  return setting === 'auto' ? autoDrawers(paths) : toDrawers(setting);
}

/** Default drawers: one per top-level folder holding notes, biggest first. */
export function autoDrawers(paths: string[]): Drawer[] {
  const counts = new Map<string, number>();
  for (const path of paths) {
    const i = path.indexOf('/');
    if (i === -1) continue;
    const top = path.slice(0, i);
    counts.set(top, (counts.get(top) ?? 0) + 1);
  }
  const sorted = [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
  return toDrawers(sorted.map(([folder]) => ({ label: folder, folder })));
}

export function drawerOf(path: string, drawers: Drawer[]): string | null {
  let best: Drawer | null = null;
  for (const d of drawers) {
    if (path.startsWith(`${d.folder}/`) && (!best || d.folder.length > best.folder.length)) best = d;
  }
  return best?.id ?? null;
}
