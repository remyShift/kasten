import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readVaultFile } from './vault-file';

const VAULT = fileURLToPath(new URL('../../../test/fixtures/vault', import.meta.url));
const attachments = ['Images/diagram.png', 'Images/notes.txt'];

describe('readVaultFile', () => {
  it('serves a known attachment with its content type', async () => {
    const file = await readVaultFile(VAULT, attachments, 'Images/diagram.png');
    expect(file?.contentType).toBe('image/png');
    expect(file?.body.byteLength).toBeGreaterThan(0);
  });

  it('refuses notes, unknown files and traversal', async () => {
    expect(await readVaultFile(VAULT, attachments, 'Knowledge/Architecture/CQRS.md')).toBeNull();
    expect(await readVaultFile(VAULT, attachments, 'Images/other.png')).toBeNull();
    expect(await readVaultFile(VAULT, [...attachments, '../config.json'], '../config.json')).toBeNull();
  });

  it('serves only media types, never other files of the vault', async () => {
    expect(await readVaultFile(VAULT, attachments, 'Images/notes.txt')).toBeNull();
  });
});

