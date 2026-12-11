export type LinkResolver = (target: string) => string | null;

const normalize = (value: string) => value.trim().toLowerCase().replace(/\.md$/, '');
const basename = (path: string) => path.split('/').pop() ?? path;

/** Resolves a wikilink target the way Obsidian does: by file name, shortest path wins on ambiguity. */
export function createLinkResolver(paths: string[]): LinkResolver {
  const byName = new Map<string, string[]>();
  for (const path of paths) {
    const key = normalize(basename(path));
    byName.set(key, [...(byName.get(key) ?? []), path]);
  }
  return (target) => {
    const wanted = normalize(target);
    if (!wanted) return null;
    const candidates = byName.get(basename(wanted)) ?? [];
    const matching = wanted.includes('/')
      ? candidates.filter((p) => `/${normalize(p)}`.endsWith(`/${wanted}`))
      : candidates;
    if (matching.length === 0) return null;
    return [...matching].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  };
}
