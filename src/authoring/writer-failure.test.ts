import { mkdirSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

// A disk that fills up in the middle of writing the temporary file.
vi.mock('node:fs/promises', async (original) => {
  const fs = await original<typeof import('node:fs/promises')>();
  return {
    ...fs,
    writeFile: async (path: string, data: string, options: object) => {
      await fs.writeFile(path, data.slice(0, 1), options);
      throw Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });
    },
  };
});

const { createNote } = await import('./writer');

describe('createNote on a failing disk', () => {
  it('leaves no partial temporary file in the vault', async () => {
    const vault = mkdtempSync(join(tmpdir(), 'kasten-writer-fail-'));
    mkdirSync(join(vault, 'Inbox'));
    await expect(createNote(vault, 'Inbox/Answer.md', 'Body')).rejects.toThrow(/ENOSPC/);
    expect(readdirSync(join(vault, 'Inbox'))).toEqual([]);
  });
});

describe('updateNote on a failing disk', () => {
  it('leaves the note untouched and no partial temporary file', async () => {
    const { contentVersion, updateNote } = await import('./writer');
    const { readFileSync, writeFileSync } = await import('node:fs');
    const vault = mkdtempSync(join(tmpdir(), 'kasten-update-fail-'));
    mkdirSync(join(vault, 'Inbox'));
    writeFileSync(join(vault, 'Inbox', 'Note.md'), 'Before');
    await expect(updateNote(vault, 'Inbox/Note.md', 'After', contentVersion('Before'))).rejects.toThrow(/ENOSPC/);
    expect(readdirSync(join(vault, 'Inbox'))).toEqual(['Note.md']);
    expect(readFileSync(join(vault, 'Inbox', 'Note.md'), 'utf8')).toBe('Before');
  });
});
