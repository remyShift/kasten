import { existsSync, realpathSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';

/**
 * The segments of a vault-relative path, or null when it could leave the vault or reach a hidden
 * file: no absolute path, no empty, `.` or `..` segment, no segment starting with a dot.
 */
export function vaultSegments(relativePath: string): string[] | null {
  if (!relativePath || isAbsolute(relativePath) || relativePath.includes('\\')) return null;
  const segments = relativePath.split('/');
  if (segments.some((s) => s === '' || s === '.' || s === '..' || s.startsWith('.'))) return null;
  return segments;
}

/** Whether an existing path, symlinks resolved, lies strictly inside the vault. */
export function isInsideVault(vaultDir: string, existingPath: string): boolean {
  const rel = relative(realpathSync(vaultDir), realpathSync(existingPath));
  return !(rel === '' || rel.startsWith(`..${sep}`) || rel === '..' || isAbsolute(rel));
}

/**
 * The single gate for any vault path coming from a URL. Returns the absolute path of an
 * existing file inside the vault, or null: no traversal, no absolute path, no hidden
 * segment, and no symlink that resolves outside the vault.
 */
export function resolveVaultPath(vaultDir: string, relativePath: string): string | null {
  const segments = vaultSegments(relativePath);
  if (!segments) return null;
  const candidate = join(vaultDir, ...segments);
  if (!existsSync(candidate) || !isInsideVault(vaultDir, candidate)) return null;
  return candidate;
}
