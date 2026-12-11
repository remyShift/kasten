import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { scanVaultFiles } from './vault-files';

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
