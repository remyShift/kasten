import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveVaultPath, vaultSegments } from './vault-path';

const vault = mkdtempSync(join(tmpdir(), 'tiroir-vault-'));
mkdirSync(join(vault, 'Knowledge'));
writeFileSync(join(vault, 'Knowledge', 'CQRS.md'), 'x');
const outside = mkdtempSync(join(tmpdir(), 'tiroir-outside-'));
writeFileSync(join(outside, 'secret.md'), 'x');
symlinkSync(outside, join(vault, 'Escape'));

describe('resolveVaultPath', () => {
  it('returns the absolute path of a file inside the vault', () => {
    expect(resolveVaultPath(vault, 'Knowledge/CQRS.md')).toBe(join(vault, 'Knowledge', 'CQRS.md'));
  });

  it.each([
    ['parent traversal', '../secret.md'],
    ['traversal in the middle', 'Knowledge/../../secret.md'],
    ['absolute path', '/etc/passwd'],
    ['hidden folder', '.obsidian/app.json'],
    ['hidden file', 'Knowledge/.secret.md'],
    ['empty path', ''],
    ['symlink leaving the vault', 'Escape/secret.md'],
  ])('refuses a %s', (_case, path) => {
    expect(resolveVaultPath(vault, path)).toBeNull();
  });

  it('returns null for a file that does not exist', () => {
    expect(resolveVaultPath(vault, 'Knowledge/Missing.md')).toBeNull();
  });
});

describe('vaultSegments', () => {
  it('splits a safe path and refuses anything that could leave the vault', () => {
    expect(vaultSegments('Knowledge/CQRS.md')).toEqual(['Knowledge', 'CQRS.md']);
    for (const path of ['', '/etc', '../x', 'a/./b', 'a//b', '.git/config', 'a\\..\\b']) expect(vaultSegments(path)).toBeNull();
  });
});
