import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { contentVersion } from '@/authoring/writer';
import { chosenFolderProblem, findMissingVault, typedFolder } from './vault-folder';

/** A fresh temporary folder. */
const folder = (prefix = 'kasten-folder-') => mkdtempSync(join(tmpdir(), prefix));

/** A folder Obsidian has opened: it holds `.obsidian/`. */
function obsidianVault(): string {
  const dir = folder('kasten-vault-');
  mkdirSync(join(dir, '.obsidian'));
  return dir;
}

/** A config file with this text, in a folder of its own; returns its path. */
function configFile(text: string): string {
  const path = join(folder('kasten-config-'), 'config.json');
  writeFileSync(path, text);
  return path;
}

describe('finding out whether the app has a vault to open (ADR 0023)', () => {
  it('has none when there is no config file yet', async () => {
    const configPath = join(folder(), 'kasten', 'config.json');
    expect(await findMissingVault(configPath)).toEqual({
      reason: 'no-config',
      vaultDir: null,
      version: null,
      configPath,
    });
  });

  it('has none when the config names no vault folder, and gives the version to save against', async () => {
    const configPath = configFile('{}');
    expect(await findMissingVault(configPath)).toEqual({
      reason: 'no-vault-dir',
      vaultDir: null,
      version: contentVersion(Buffer.from('{}')),
      configPath,
    });
    expect((await findMissingVault(configFile('{ "vaultDir": "  " }')))?.reason).toBe('no-vault-dir');
  });

  it('has none when the folder the config names is not there, or is a file', async () => {
    const parent = folder();
    const configPath = configFile(JSON.stringify({ vaultDir: join(parent, 'gone') }));
    expect(await findMissingVault(configPath)).toMatchObject({ reason: 'not-found', vaultDir: join(parent, 'gone') });

    writeFileSync(join(parent, 'file.md'), '');
    const onAFile = configFile(JSON.stringify({ vaultDir: join(parent, 'file.md') }));
    expect((await findMissingVault(onAFile))?.reason).toBe('not-a-folder');
  });

  it('reads a relative vault folder against the config file, as the settings do', async () => {
    const configPath = configFile('{ "vaultDir": "./vault" }');
    expect((await findMissingVault(configPath))?.vaultDir).toBe(join(configPath, '..', 'vault'));
  });

  it('has one when the folder exists, even before Obsidian opened it: a config that worked keeps working', async () => {
    expect(await findMissingVault(configFile(JSON.stringify({ vaultDir: folder() })))).toBeNull();
  });

  it('leaves a config that is not JSON to the startup error, which says what is wrong with it', async () => {
    expect(await findMissingVault(configFile('{ "vaultDir": '))).toBeNull();
  });
});

describe('checking the folder typed in the vault dialog', () => {
  it('takes an absolute path to a folder Obsidian has opened', async () => {
    expect(await chosenFolderProblem(obsidianVault())).toBeNull();
  });

  it('refuses a relative path, a missing folder, a file, and a folder without .obsidian', async () => {
    const parent = folder();
    writeFileSync(join(parent, 'note.md'), '');
    expect(await chosenFolderProblem('vault')).toBe('not-absolute');
    expect(await chosenFolderProblem(join(parent, 'gone'))).toBe('not-found');
    expect(await chosenFolderProblem(join(parent, 'note.md'))).toBe('not-a-folder');
    expect(await chosenFolderProblem(join(parent, 'note.md', 'below'))).toBe('not-found');
    expect(await chosenFolderProblem(parent)).toBe('not-a-vault');
  });

  it('reads a typed path trimmed, with ~ as the home folder', () => {
    expect(typedFolder('  /notes/vault/  ')).toBe('/notes/vault');
    expect(typedFolder('~')).toBe(homedir());
    expect(typedFolder('~/Notes')).toBe(join(homedir(), 'Notes'));
    expect(typedFolder('vault')).toBe('vault');
  });
});
