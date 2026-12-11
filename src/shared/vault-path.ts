import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * The single gate for any vault path coming from a URL. Returns the absolute path of an
 * existing file inside the vault, or null: no traversal, no absolute path, no hidden
 * segment, and no symlink that resolves outside the vault.
 */
export function resolveVaultPath(vaultDir: string, relativePath: string): string | null {
  if (!relativePath || isAbsolute(relativePath)) return null;
  const segments = relativePath.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..' || s.startsWith('.'))) return null;
  const candidate = join(vaultDir, ...segments);
  if (!existsSync(candidate)) return null;
  const real = realpathSync(candidate);
  const root = realpathSync(vaultDir);
  const rel = relative(root, real);
  if (rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel)) return null;
  return candidate;
}
