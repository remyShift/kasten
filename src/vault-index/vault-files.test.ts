import { mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scanAttachments, scanExcludedNotes, scanVaultFiles } from './vault-files';

const VAULT = fileURLToPath(new URL('../../test/fixtures/vault', import.meta.url));

describe('scanVaultFiles', () => {
  it('reads markdown notes, skips hidden folders and excluded paths', async () => {
    const files = await scanVaultFiles(VAULT, ['Templates/**']);
    expect(files.map((f) => f.relativePath).sort()).toEqual([
      'Inbox/idea.md',
      'Journal/2026/June/11-06-2026.md',
      'Knowledge/Architecture/CQRS.md',
      'Knowledge/Architecture/Repository.md',
      'Knowledge/Blind spots.md',
      'Writing/Scheduled/09-12-2026 - first event.md',
    ]);
    expect(files.every((f) => f.raw.length > 0 && f.mtimeMs > 0)).toBe(true);
  });

  it('reads everything visible when nothing is excluded', async () => {
    const files = await scanVaultFiles(VAULT, []);
    expect(files.map((f) => f.relativePath)).toContain('Templates/Daily.md');
  });
});

describe('scanVaultFiles and Unicode', () => {
  it('returns paths in NFC even when the file system stores them decomposed', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'tiroir-nfd-'));
    writeFileSync(join(dir, 'Café.md'.normalize('NFD')), 'x');
    const [file] = await scanVaultFiles(dir, []);
    expect(file.relativePath).toBe('Café.md'.normalize('NFC'));
  });
});

describe('scanAttachments', () => {
  it('lists the non-markdown files, skipping hidden folders and excluded paths', async () => {
    expect(await scanAttachments(VAULT, ['Templates/**'])).toEqual(['Images/diagram.png', 'Images/notes.txt']);
  });
});

describe('scanExcludedNotes', () => {
  it('lists the markdown notes the settings exclude, by folder or by file, still skipping hidden folders', async () => {
    expect(await scanExcludedNotes(VAULT, ['Templates/**'])).toEqual(['Templates/Capture.md', 'Templates/Daily.md']);
    expect(await scanExcludedNotes(VAULT, ['Templates/', 'Inbox/idea.md'])).toEqual(['Inbox/idea.md', 'Templates/Capture.md', 'Templates/Daily.md']);
    expect(await scanExcludedNotes(VAULT, [])).toEqual([]);
  });
});

describe('scanVaultFiles and symbolic links', () => {
  it('skips symlinked files, which could point outside the vault', async () => {
    const outside = mkdtempSync(join(tmpdir(), 'tiroir-outside-'));
    writeFileSync(join(outside, 'secret.md'), 'x');
    const dir = mkdtempSync(join(tmpdir(), 'tiroir-links-'));
    writeFileSync(join(dir, 'real.md'), 'x');
    symlinkSync(join(outside, 'secret.md'), join(dir, 'linked.md'));
    expect((await scanVaultFiles(dir, [])).map((f) => f.relativePath)).toEqual(['real.md']);
  });
});

