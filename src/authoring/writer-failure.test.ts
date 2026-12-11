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
    const vault = mkdtempSync(join(tmpdir(), 'tiroir-writer-fail-'));
    mkdirSync(join(vault, 'Inbox'));
    await expect(createNote(vault, 'Inbox/Answer.md', 'Body')).rejects.toThrow(/ENOSPC/);
    expect(readdirSync(join(vault, 'Inbox'))).toEqual([]);
  });
});
