import { mkdtempSync, mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveVaultPath } from './resolve-vault-path';

const vault = mkdtempSync(join(tmpdir(), 'kasten-vault-'));
mkdirSync(join(vault, 'Knowledge'));
writeFileSync(join(vault, 'Knowledge', 'CQRS.md'), 'x');
const outside = mkdtempSync(join(tmpdir(), 'kasten-outside-'));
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
