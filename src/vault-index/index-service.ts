import { openDatabase, type Database } from './sqlite';
import { watch } from 'chokidar';
import { mkdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { drawersFor, type Drawer } from './drawers';
import { deduceDateFormat, type DeducedDateFormat } from './date-format';
import { buildGraph } from './graph-builder';
import { applyGraphSchema, replaceGraph } from './graph-store';
import { cacheDir, defaultConfigPath, loadSettings, type VaultSettings } from '@/settings/settings';
import { findMissingVault, type MissingVault } from '@/settings/vault-folder';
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

/** Judged only on the segments inside the vault: the vault itself may live under a dot-folder. */
export function isHiddenInVault(vaultDir: string, absolutePath: string): boolean {
  const rel = relative(vaultDir, absolutePath);
  return rel !== '' && rel.split('/').some((segment) => segment.startsWith('.'));
}

export interface RebuildResult {
  count: number;
  drawers: Drawer[];
  attachments: string[];
  excludedNotes: string[];
  dateFormat: DeducedDateFormat;
}

export async function rebuildIndex(db: Database, settings: VaultSettings): Promise<RebuildResult> {
  applyGraphSchema(db);
  const [files, attachments, excludedNotes] = await Promise.all([
    scanVaultFiles(settings.vaultDir, settings.exclude),
    scanAttachments(settings.vaultDir, settings.exclude),
    scanExcludedNotes(settings.vaultDir, settings.exclude),
  ]);
  const paths = files.map((file) => file.relativePath);
  const drawers = drawersFor(settings.drawers, paths);
  replaceGraph(db, buildGraph(files, drawers));
  return { count: files.length, drawers, attachments, excludedNotes, dateFormat: deduceDateFormat(db, settings) };
}

interface IndexState {
  db: Database;
  settings: VaultSettings;
  drawers: Drawer[];
  attachments: string[];
  /** Notes the settings exclude: never shown, but a link to one does not ask for a note. */
  excludedNotes: string[];
  /** What the notes say, whether the config names a format or not (ADR 0048). */
  dateFormat: DeducedDateFormat;
  /** The rebuild running or last run: rebuilds go one after another. */
  rebuilds: Promise<void>;
}

// Next bundles instrumentation and routes separately, so module-level state would not be shared: keep it on globalThis.
const STATE_KEY = Symbol.for('kasten.index');
const ERROR_KEY = Symbol.for('kasten.index-error');
const STARTING_KEY = Symbol.for('kasten.index-starting');
const holder = globalThis as typeof globalThis & {
  [STATE_KEY]?: IndexState;
  [ERROR_KEY]?: string;
  [STARTING_KEY]?: Promise<MissingVault | null>;
};

export function getStartupError(): string | null {
  return holder[ERROR_KEY] ?? null;
}

/** No index yet: the app started without a vault (ADR 0023), or could not start. */
export class IndexNotReadyError extends Error {
  constructor() {
    super('Index not started yet');
  }
}

export function getIndex(): IndexState {
  const state = holder[STATE_KEY];
  if (!state) throw new IndexNotReadyError();
  return state;
}

export function isIndexReady(): boolean {
  return holder[STATE_KEY] !== undefined;
}

/** The first rebuild of a vault can take a while. */
export function isIndexStarting(): boolean {
  return holder[STARTING_KEY] !== undefined;
}

/** Settles once the start under way, if any, has finished, whether it opened a vault or not. */
export async function startUnderWay(): Promise<void> {
  await holder[STARTING_KEY]?.catch(() => {});
}

/** Rebuilds the index now, for a page that must show a note the app has just written. */
export function refreshIndex(): Promise<void> {
  return queued(rebuildNow);
}

/**
 * Reads the config and Obsidian's settings again, then rebuilds the index with them, after a save on
 * the settings page. The vault folder stays the one the app started on until a restart (ADR 0018).
 * Queued with the rebuilds, so the file is read when the reload starts: of two saves in a row, the
 * later one is applied last.
 */
export function reloadSettings(configPath = defaultConfigPath()): Promise<void> {
  return queued(async () => {
    const state = getIndex();
    state.settings = await loadSettings(configPath, state.settings.vaultDir);
    await rebuildNow();
  });
}

/** Puts in force the date format just written in the config (ADR 0048). The index holds dates as written: no rebuild. */
export function settleDateFormat(dateFormat: string): void {
  const state = getIndex();
  state.settings = { ...state.settings, dateFormat };
}

function queued(task: () => Promise<void>): Promise<void> {
  const state = getIndex();
  const run = state.rebuilds.then(task);
  state.rebuilds = run.catch(() => {});
  return run;
}

async function rebuildNow(): Promise<void> {
  const state = getIndex();
  const next = await rebuildIndex(state.db, state.settings);
  state.drawers = next.drawers;
  state.attachments = next.attachments;
  state.excludedNotes = next.excludedNotes;
  state.dateFormat = next.dateFormat;
}

/**
 * When the config names no vault folder that exists, nothing starts: this says why, and the vault
 * dialog asks for one (ADR 0023).
 */
export function startIndexing(configPath = defaultConfigPath()): Promise<MissingVault | null> {
  // One start at a time: a second caller waits for the one under way.
  const running = holder[STARTING_KEY];
  if (running) return running;
  const run = startNow(configPath).finally(() => delete holder[STARTING_KEY]);
  holder[STARTING_KEY] = run;
  return run;
}

async function startNow(configPath: string): Promise<MissingVault | null> {
  try {
    const missing = await findMissingVault(configPath);
    if (!missing) await start(configPath);
    delete holder[ERROR_KEY];
    return missing;
  } catch (error) {
    holder[ERROR_KEY] = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

async function start(configPath: string): Promise<void> {
  const settings = await loadSettings(configPath);
  mkdirSync(cacheDir(), { recursive: true });
  const db = openDatabase(join(cacheDir(), 'graph.db'));
  const { count, ...built } = await rebuildIndex(db, settings).catch((error: unknown) => {
    db.close();
    throw error;
  });
  const state: IndexState = { db, settings, ...built, rebuilds: Promise.resolve() };
  holder[STATE_KEY] = state;
  console.log(`[kasten] index ready: ${count} notes`);

  const rebuild = serialize(async () => {
    try {
      await queued(rebuildNow);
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
