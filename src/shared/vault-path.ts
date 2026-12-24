import { isAbsolute } from 'node:path';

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
