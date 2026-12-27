const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');
/** Route params may arrive encoded or already decoded depending on the router: decode only when it is valid. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

/** Composed (NFC), as note names are written: macOS may send a URL in decomposed form (NFD). */
export const decodeSegments = (segments: string[]) => segments.map(decodeSegment).join('/').normalize('NFC');

export function noteHref(notePath: string): string {
  return `/notes/${encodePath(notePath.replace(/\.md$/, ''))}`;
}

export function corkboardHref(
  notePath: string,
  scope: { by: 'links' | 'folders'; depth: number | 'all' } = { by: 'links', depth: 1 },
): string {
  const href = `/corkboard/${encodePath(notePath.replace(/\.md$/, ''))}`;
  const query = new URLSearchParams();
  if (scope.by === 'folders') query.set('by', 'folders');
  if (scope.depth !== 1) query.set('depth', String(scope.depth));
  return query.size === 0 ? href : `${href}?${query}`;
}

export function notePathFromSegments(segments: string[]): string {
  return `${decodeSegments(segments)}.md`;
}

export function folderHref(folder: string): string {
  return folder ? `/drawer/${encodePath(folder)}` : '/drawer';
}

export function folderFromSegments(segments: string[] | undefined): string {
  return segments ? decodeSegments(segments) : '';
}

export function projectHref(name: string): string {
  return `/projects/${encodeURIComponent(name)}`;
}

export function projectTimelineHref(name: string): string {
  return `${projectHref(name)}/timeline`;
}

export function projectFromSegment(segment: string): string {
  return decodeSegments([segment]);
}
