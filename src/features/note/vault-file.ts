import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { resolveVaultPath } from '@/shared/resolve-vault-path';

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.avif': 'image/avif',
  '.bmp': 'image/bmp',
  '.pdf': 'application/pdf',
};

/** Reads an attachment for the browser: only media files the index listed, never notes or other files, never outside the vault. */
export async function readVaultFile(
  vaultDir: string,
  attachments: string[],
  path: string,
): Promise<{ body: Buffer; contentType: string } | null> {
  const contentType = CONTENT_TYPES[extname(path).toLowerCase()];
  if (!contentType || !attachments.includes(path)) return null;
  const absolute = resolveVaultPath(vaultDir, path);
  if (!absolute) return null;
  return { body: await readFile(absolute), contentType };
}
