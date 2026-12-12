import Database from 'better-sqlite3';
import { watch } from 'chokidar';
import { mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { autoDrawers, toDrawers, type Drawer } from './drawers';
import { buildGraph } from './graph-builder';
import { applyGraphSchema, replaceGraph } from './graph-store';
import { cacheDir, loadSettings, type VaultSettings } from '@/settings/settings';
import { scanAttachments, scanExcludedNotes, scanVaultFiles } from './vault-files';

export function debounce(fn: () => void, ms: number): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return () => {
    clearTimeout(timer);
    timer = setTimeout(fn, ms);
  };
}

/** Runs an async task one at a time; triggers that arrive while it runs collapse into a single rerun. */
export function serialize(task: () => Promise<void>): () => void {
  let running = false;
  let pending = false;
  async function run() {
    running = true;
    do {
      pending = false;
      await task();
    } while (pending);
    running = false;
  }
  return () => {
    if (running) pending = true;
    else void run();
  };
}

/** Whether a watched path is hidden, judged only on its segments inside the vault (the vault itself may live under a dot-folder). */
export function isHiddenInVault(vaultDir: string, absolutePath: string): boolean {
  const rel = relative(vaultDir, absolutePath);
  return rel !== '' && rel.split('/').some((segment) => segment.startsWith('.'));
}

export interface RebuildResult {
  count: number;
  drawers: Drawer[];
  attachments: string[];
  excludedNotes: string[];
}

export async function rebuildIndex(db: Database.Database, settings: VaultSettings): Promise<RebuildResult> {
  applyGraphSchema(db);
  const [files, attachments, excludedNotes] = await Promise.all([
    scanVaultFiles(settings.vaultDir, settings.exclude),
    scanAttachments(settings.vaultDir, settings.exclude),
    scanExcludedNotes(settings.vaultDir, settings.exclude),
  ]);
  const drawers =
    settings.drawers === 'auto' ? autoDrawers(files.map((f) => f.relativePath)) : toDrawers(settings.drawers);
  replaceGraph(db, buildGraph(files, drawers));
  return { count: files.length, drawers, attachments, excludedNotes };
}

interface IndexState {
  db: Database.Database;
  settings: VaultSettings;
  drawers: Drawer[];
  attachments: string[];
  /** Notes the settings exclude: never shown, but a link to one does not ask for a note. */
  excludedNotes: string[];
}

// Next bundles instrumentation and routes separately, so module-level state would not be shared: keep it on globalThis.
const STATE_KEY = Symbol.for('kasten.index');
const ERROR_KEY = Symbol.for('kasten.index-error');
const holder = globalThis as typeof globalThis & { [STATE_KEY]?: IndexState; [ERROR_KEY]?: string };

/** Why the index could not start, if it could not. */
export function getStartupError(): string | null {
  return holder[ERROR_KEY] ?? null;
}

/** The live index, available once `startIndexing` has run. */
export function getIndex(): IndexState {
  const state = holder[STATE_KEY];
  if (!state) throw new Error('Index not started yet');
  return state;
}

/** Rebuilds the index now, for a page that must show a note the app has just written. */
export async function refreshIndex(): Promise<void> {
  const state = getIndex();
  const next = await rebuildIndex(state.db, state.settings);
  state.drawers = next.drawers;
  state.attachments = next.attachments;
  state.excludedNotes = next.excludedNotes;
}

export async function startIndexing(): Promise<void> {
  try {
    await start();
    delete holder[ERROR_KEY];
  } catch (error) {
    holder[ERROR_KEY] = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

async function start(): Promise<void> {
  const settings = await loadSettings();
  mkdirSync(cacheDir(), { recursive: true });
  const db = new Database(join(cacheDir(), 'graph.db'));
  const { count, drawers, attachments, excludedNotes } = await rebuildIndex(db, settings);
  const state: IndexState = { db, settings, drawers, attachments, excludedNotes };
  holder[STATE_KEY] = state;
  console.log(`[kasten] index ready: ${count} notes`);

  const rebuild = serialize(async () => {
    try {
      const next = await rebuildIndex(db, settings);
      state.drawers = next.drawers;
      state.attachments = next.attachments;
      state.excludedNotes = next.excludedNotes;
    } catch (e) {
      console.error('[kasten] rebuild failed', e);
    }
  });
  const refresh = debounce(rebuild, 500);
  watch(settings.vaultDir, {
    ignoreInitial: true,
    ignored: (p: string) => isHiddenInVault(settings.vaultDir, p),
  }).on('all', () => refresh());
}
