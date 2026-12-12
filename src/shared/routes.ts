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

/** The corkboard centred on a note; its route segments read back with `notePathFromSegments`. */
export function corkboardHref(notePath: string, depth: 1 | 2 = 1): string {
  const href = `/corkboard/${encodePath(notePath.replace(/\.md$/, ''))}`;
  return depth === 1 ? href : `${href}?depth=${depth}`;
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

/** A project's board; its name is the name of its folder. */
export function projectHref(name: string): string {
  return `/projects/${encodeURIComponent(name)}`;
}

/** A project's timeline. */
export function projectTimelineHref(name: string): string {
  return `${projectHref(name)}/timeline`;
}

export function projectFromSegment(segment: string): string {
  return decodeSegments([segment]);
}
