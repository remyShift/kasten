import { randomBytes } from 'node:crypto';
import { chmod, readFile, realpath, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { contentVersion } from '@/authoring/writer';
import { userConfigSchema } from './user-config';

/**
 * The writer of the config file (ADR 0018), on the vault writer's terms (ADR 0002, 0007): it writes
 * only what the settings page saves, refuses when the file changed since it was read, and replaces
 * the file whole through a temporary file. It writes the JSON as the page holds it, never the parsed
 * config, so keys the schema does not know survive and no default is written.
 */

export type RawConfig = Record<string, unknown>;

/** Two spaces, as a hand-written config usually has. */
const JSON_INDENT = 2;
/** Random bytes in the name of the file a save is written to first: enough never to meet another one. */
const STAGING_NAME_BYTES = 4;
/** The permission bits of a file mode, kept from the replaced config. */
const PERMISSION_BITS = 0o777;

/** The config as written on disk, with the version to give back on save. */
export interface EditableConfig {
  config: RawConfig;
  version: string;
}

export interface ConfigIssue {
  path: (string | number)[];
  message: string;
}

/**
 * Keys that run a command, pick what it runs on each question, or send the vault to an address: only
 * ever changed by hand, in the file.
 */
export const LOCKED_CONFIG_KEYS = [
  'semanticSearch.command',
  'semanticSearch.args',
  'semanticSearch.tool',
  'semanticSearch.queryArgument',
  'semanticSearch.limitArgument',
  'archivist.claude.command',
  'archivist.local.url',
] as const;

export type LockedConfigKey = (typeof LOCKED_CONFIG_KEYS)[number];

export class UnreadableConfigError extends Error {
  constructor(configPath: string, options?: ErrorOptions) {
    super(`The config file ${configPath} is not a JSON object`, options);
  }
}

/** The config would not load: nothing was written. */
export class InvalidConfigError extends Error {
  constructor(readonly issues: ConfigIssue[]) {
    super(`The config is invalid: ${issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  }
}

/** The file changed on disk since it was read: nothing was written, and this is what the disk holds now. */
export class ConfigConflictError extends Error {
  constructor(readonly current: EditableConfig) {
    super('The config file changed on disk since it was read');
  }
}

export class LockedConfigKeyError extends Error {
  constructor(readonly key: LockedConfigKey) {
    super(`${key} is only changed by hand, in the config file`);
  }
}

/** Reads the config file to edit it: the JSON as written, and its version (the sha-256 of its bytes). */
export async function readConfigForEdit(configPath: string): Promise<EditableConfig> {
  const bytes = await readFile(configPath);
  let config: unknown;
  try {
    config = JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    throw new UnreadableConfigError(configPath, { cause: error });
  }
  if (!isObject(config)) throw new UnreadableConfigError(configPath);
  return { config, version: contentVersion(bytes) };
}

/**
 * Replaces the config file with this config, only if the file is still at the version it was read at,
 * the config would load, and no locked key changed.
 */
export async function updateConfig(configPath: string, config: unknown, version: string): Promise<{ version: string }> {
  const next = loadableConfig(config);
  const file = await realpath(configPath);
  return withLock(file, async () => {
    const before = await readConfigForEdit(file);
    if (before.version !== version) throw new ConfigConflictError(before);
    refuseLockedChanges(before.config, next);
    const bytes = Buffer.from(`${JSON.stringify(next, null, JSON_INDENT)}\n`, 'utf8');
    await replaceFile(file, bytes, version);
    return { version: contentVersion(bytes) };
  });
}

function loadableConfig(config: unknown): RawConfig {
  const parsed = userConfigSchema.safeParse(config);
  if (!parsed.success)
    throw new InvalidConfigError(
      parsed.error.issues.map((issue) => ({
        path: issue.path.filter((segment): segment is string | number => typeof segment !== 'symbol'),
        message: issue.message,
      })),
    );
  return config as RawConfig;
}

function refuseLockedChanges(before: RawConfig, next: RawConfig): void {
  const changed = LOCKED_CONFIG_KEYS.find(
    (key) => JSON.stringify(valueAt(before, key)) !== JSON.stringify(valueAt(next, key)),
  );
  if (changed) throw new LockedConfigKeyError(changed);
}

/** Writes a temporary file next to the config, checks the config once more, then renames over it. */
async function replaceFile(file: string, bytes: Buffer, version: string): Promise<void> {
  const staging = join(dirname(file), `.kasten-config-${randomBytes(STAGING_NAME_BYTES).toString('hex')}.tmp`);
  try {
    await writeFile(staging, bytes, { flag: 'wx' });
    await chmod(staging, (await stat(file)).mode & PERMISSION_BITS);
    const current = await readConfigForEdit(file);
    if (current.version !== version) throw new ConfigConflictError(current);
    await rename(staging, file);
  } finally {
    await unlink(staging).catch(() => {});
  }
}

const valueAt = (config: RawConfig, key: string): unknown =>
  key.split('.').reduce<unknown>((node, segment) => (isObject(node) ? node[segment] : undefined), config);

const isObject = (value: unknown): value is RawConfig =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// One save at a time in this process, so two saves from the same version never both pass the check.
// Kept on globalThis because Next bundles each route with its own module copy.
const LOCKS_KEY = Symbol.for('kasten.config-writer-locks');
const locks = ((globalThis as Record<symbol, unknown>)[LOCKS_KEY] ??= new Map<string, Promise<unknown>>()) as Map<
  string,
  Promise<unknown>
>;

async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  const run = previous.catch(() => {}).then(task);
  const tail = run.catch(() => {});
  locks.set(key, tail);
  try {
    return await run;
  } finally {
    if (locks.get(key) === tail) locks.delete(key);
  }
}
