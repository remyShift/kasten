import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { readConfigForEdit, UnreadableConfigError } from './config-writer';
import { configuredVaultDir } from './settings';

/**
 * Whether the app has a vault folder to open, and whether a folder typed in the vault dialog can be
 * one (ADR 0023).
 */

/** Why a folder named as the vault cannot be opened. */
export type FolderProblem = 'not-found' | 'not-a-folder';

/** Why the app starts without a vault. */
export type MissingVaultReason = 'no-config' | 'no-vault-dir' | FolderProblem;

/** Why a folder typed in the vault dialog is refused. */
export type ChosenFolderProblem = FolderProblem | 'not-absolute' | 'not-a-vault';

export interface MissingVault {
  reason: MissingVaultReason;
  /** The folder the config names, resolved, when it names one. */
  vaultDir: string | null;
  /** The Version of the config file, or null when there is no file yet: the dialog saves against it. */
  version: string | null;
  /** Where the config file is, or will be. */
  configPath: string;
}

/** The folder Obsidian keeps a vault's settings in, which it creates the first time it opens the vault. */
const OBSIDIAN_FOLDER = '.obsidian';

/**
 * Why the app has no vault to open, or null when it has one. A config file that is not a JSON object
 * gives null too: the startup error names it and says what is wrong, and only a hand can fix it.
 */
export async function findMissingVault(configPath: string): Promise<MissingVault | null> {
  let read;
  try {
    read = await readConfigForEdit(configPath);
  } catch (error) {
    if (isNotFound(error)) return { reason: 'no-config', vaultDir: null, version: null, configPath };
    if (error instanceof UnreadableConfigError) return null;
    throw error;
  }
  const { config, version } = read;
  if (typeof config.vaultDir !== 'string' || config.vaultDir.trim() === '')
    return { reason: 'no-vault-dir', vaultDir: null, version, configPath };
  const vaultDir = configuredVaultDir(configPath, config.vaultDir);
  const problem = await folderProblem(vaultDir);
  return problem ? { reason: problem, vaultDir, version, configPath } : null;
}

/** A folder as typed in the vault dialog: trimmed, a leading `~` read as the home folder. */
export function typedFolder(input: string): string {
  const trimmed = input.trim();
  const expanded = trimmed === '~' || trimmed.startsWith('~/') ? join(homedir(), trimmed.slice(1)) : trimmed;
  return isAbsolute(expanded) ? resolve(expanded) : expanded;
}

/**
 * Why a folder typed in the vault dialog cannot be the vault, or null when it can: an absolute path to
 * a folder Obsidian has opened. Stricter than the check at startup, so a typo or the folder above the
 * vault is caught before it is written in the config.
 */
export async function chosenFolderProblem(dir: string): Promise<ChosenFolderProblem | null> {
  if (!isAbsolute(dir)) return 'not-absolute';
  const problem = await folderProblem(dir);
  if (problem) return problem;
  return (await folderProblem(join(dir, OBSIDIAN_FOLDER))) ? 'not-a-vault' : null;
}

async function folderProblem(dir: string): Promise<FolderProblem | null> {
  try {
    return (await stat(dir)).isDirectory() ? null : 'not-a-folder';
  } catch (error) {
    if (isNotFound(error)) return 'not-found';
    throw error;
  }
}

/** A path that leads nowhere: nothing there, or a file where a folder should be. */
const isNotFound = (error: unknown): boolean => {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
};
