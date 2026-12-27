import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import { vaultSegments } from './vault-path';

export function resolveVaultPath(vaultDir: string, relativePath: string): string | null {
  const segments = vaultSegments(relativePath);
  if (!segments) return null;
  const candidate = join(vaultDir, ...segments);
  if (!existsSync(candidate) || !isInsideVault(vaultDir, candidate)) return null;
  return candidate;
}

export function isInsideVault(vaultDir: string, existingPath: string): boolean {
  const rel = relative(realpathSync(vaultDir), realpathSync(existingPath));
  return !(rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel));
}
