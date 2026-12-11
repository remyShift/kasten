import Database from 'better-sqlite3';
import { watch } from 'chokidar';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { autoDrawers, toDrawers, type Drawer } from './drawers';
import { buildGraph } from './graph-builder';
import { applyGraphSchema, replaceGraph } from './graph-store';
import { cacheDir, loadSettings, type VaultSettings } from '@/settings/settings';
import { scanVaultFiles } from './vault-files';

export function debounce(fn: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}

export async function rebuildIndex(db: Database.Database, settings: VaultSettings): Promise<{ count: number; drawers: Drawer[] }> {
  applyGraphSchema(db);
  const files = await scanVaultFiles(settings.vaultDir, settings.exclude);
  const drawers = settings.drawers === 'auto' ? autoDrawers(files.map((f) => f.relativePath)) : toDrawers(settings.drawers);
  replaceGraph(db, buildGraph(files, drawers));
  return { count: files.length, drawers };
}

interface IndexState {
  db: Database.Database;
  settings: VaultSettings;
  drawers: Drawer[];
}

// Next bundles instrumentation and routes separately, so module-level state would not be shared: keep it on globalThis.
const STATE_KEY = Symbol.for('tiroir.index');
const holder = globalThis as typeof globalThis & { [STATE_KEY]?: IndexState };

/** The live index, available once `startIndexing` has run. */
export function getIndex(): IndexState {
  const state = holder[STATE_KEY];
  if (!state) throw new Error('Index not started yet');
  return state;
}

export async function startIndexing(): Promise<void> {
  const settings = await loadSettings();
  mkdirSync(cacheDir(), { recursive: true });
  const db = new Database(join(cacheDir(), 'graph.db'));
  const { count, drawers } = await rebuildIndex(db, settings);
  const state: IndexState = { db, settings, drawers };
  holder[STATE_KEY] = state;
  console.log(`[tiroir] index ready: ${count} notes`);

  const refresh = debounce(() => {
    rebuildIndex(db, settings)
      .then(({ drawers: next }) => {
        state.drawers = next;
      })
      .catch((e) => console.error('[tiroir] rebuild failed', e));
  }, 500);
  watch(settings.vaultDir, {
    ignoreInitial: true,
    ignored: (p: string) => p.split('/').some((segment) => segment.startsWith('.')),
  }).on('all', (_event, path) => {
    if (path.endsWith('.md')) refresh();
  });
}
