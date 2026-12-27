import { stat } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { readConfigForEdit, UnreadableConfigError } from './config-writer';
import { configuredVaultDir } from './settings';

export type FolderProblem = 'not-found' | 'not-a-folder';

export type MissingVaultReason = 'no-config' | 'no-vault-dir' | FolderProblem;

export type ChosenFolderProblem = FolderProblem | 'not-absolute' | 'not-a-vault';

export interface MissingVault {
  reason: MissingVaultReason;
  vaultDir: string | null;
  version: string | null;
  configPath: string;
}

const OBSIDIAN_FOLDER = '.obsidian';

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

export function typedFolder(input: string): string {
  const trimmed = input.trim();
  const expanded = trimmed === '~' || trimmed.startsWith('~/') ? join(homedir(), trimmed.slice(1)) : trimmed;
  return isAbsolute(expanded) ? resolve(expanded) : expanded;
}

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

const isNotFound = (error: unknown): boolean => {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === 'ENOENT' || code === 'ENOTDIR';
};
