const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');
/** Route params may arrive encoded or already decoded depending on the router: decode only when it is valid. */
function decodeSegment(segment: string): string {
  try {
    return decodeURIComponent(segment);
  } catch {
    return segment;
  }
}

const decodeSegments = (segments: string[]) => segments.map(decodeSegment).join('/');

export function noteHref(notePath: string): string {
  return `/notes/${encodePath(notePath.replace(/\.md$/, ''))}`;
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
