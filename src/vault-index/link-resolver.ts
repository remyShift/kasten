import { posix } from 'node:path';

export type LinkResolver = (target: string, fromPath?: string) => string | null;

const nfc = (value: string) => value.normalize('NFC');
const normalize = (value: string) => nfc(value).trim().toLowerCase().replace(/\.md$/, '');
const basename = (path: string) => path.split('/').pop() ?? path;

/**
 * Resolves a wikilink target the way Obsidian does: by file name, shortest path wins on
 * ambiguity; `./` and `../` are relative to the linking note, a leading `/` to the vault root.
 * Paths are compared in Unicode NFC, so decomposed file names (macOS) still match.
 */
export function createLinkResolver(paths: string[]): LinkResolver {
  const byName = new Map<string, string[]>();
  const byPath = new Map<string, string>();
  for (const path of paths) {
    const canonical = nfc(path);
    const key = normalize(basename(canonical));
    byName.set(key, [...(byName.get(key) ?? []), canonical]);
    byPath.set(normalize(canonical), canonical);
  }
  return (target, fromPath) => {
    const wanted = normalize(target);
    if (!wanted) return null;
    if (wanted.startsWith('./') || wanted.startsWith('../') || wanted.startsWith('/')) {
      const base = wanted.startsWith('/') ? '' : posix.dirname(normalize(fromPath ?? ''));
      const joined = posix.normalize(posix.join(base === '.' ? '' : base, wanted)).replace(/^\//, '');
      if (joined.startsWith('../')) return null;
      return byPath.get(joined) ?? null;
    }
    const candidates = byName.get(basename(wanted)) ?? [];
    const matching = wanted.includes('/')
      ? candidates.filter((p) => `/${normalize(p)}`.endsWith(`/${wanted}`))
      : candidates;
    if (matching.length === 0) return null;
    return [...matching].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  };
}
