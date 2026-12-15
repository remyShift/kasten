import { describe, expect, it } from 'vitest';
import {
  corkboardHref,
  folderHref,
  folderFromSegments,
  noteHref,
  notePathFromSegments,
  projectFromSegment,
  projectHref,
  projectTimelineHref,
} from './routes';

describe('note routes', () => {
  it('builds a readable note URL without the .md extension', () => {
    expect(noteHref('Knowledge/Blind spots.md')).toBe('/notes/Knowledge/Blind%20spots');
  });

  it('encodes each segment so special characters survive', () => {
    expect(noteHref('A & B/C #1?.md')).toBe('/notes/A%20%26%20B/C%20%231%3F');
  });

  it('turns route segments back into the vault path', () => {
    expect(notePathFromSegments(['Knowledge', 'Blind%20spots'])).toBe('Knowledge/Blind spots.md');
    expect(notePathFromSegments(['A%20%26%20B', 'C%20%231%3F'])).toBe('A & B/C #1?.md');
  });

  it('accepts segments the router already decoded', () => {
    expect(notePathFromSegments(['Knowledge', '100% done'])).toBe('Knowledge/100% done.md');
  });

  it('reads decomposed Unicode (as macOS may send it) as the composed form the index holds', () => {
    const nfd = encodeURIComponent('Café'.normalize('NFD'));
    expect(notePathFromSegments(['Inbox', nfd])).toBe('Inbox/Café.md'.normalize('NFC'));
    expect(folderFromSegments([nfd])).toBe('Café'.normalize('NFC'));
  });

  it('round-trips', () => {
    const path = 'Area/Ça & Là/Sub folder/x.md';
    expect(notePathFromSegments(noteHref(path).split('/').slice(2))).toBe(path);
  });
});

describe('folder routes', () => {
  it('builds folder URLs and the drawer root', () => {
    expect(folderHref('')).toBe('/drawer');
    expect(folderHref('Knowledge/Architecture')).toBe('/drawer/Knowledge/Architecture');
  });

  it('turns route segments back into a folder', () => {
    expect(folderFromSegments(undefined)).toBe('');
    expect(folderFromSegments(['Knowledge', 'Arch%20itecture'])).toBe('Knowledge/Arch itecture');
  });
});

describe('corkboard routes', () => {
  it('centres the corkboard on a note, at depth 1 unless asked', () => {
    expect(corkboardHref('Knowledge/Blind spots.md')).toBe('/corkboard/Knowledge/Blind%20spots');
    expect(corkboardHref('Knowledge/Blind spots.md', { by: 'links', depth: 2 })).toBe(
      '/corkboard/Knowledge/Blind%20spots?depth=2',
    );
    expect(corkboardHref('Knowledge/Blind spots.md', { by: 'links', depth: 'all' })).toBe(
      '/corkboard/Knowledge/Blind%20spots?depth=all',
    );
  });

  it("names the folders mode, and its depth past the note's own folder", () => {
    expect(corkboardHref('Knowledge/CQRS.md', { by: 'folders', depth: 1 })).toBe(
      '/corkboard/Knowledge/CQRS?by=folders',
    );
    expect(corkboardHref('Knowledge/CQRS.md', { by: 'folders', depth: 2 })).toBe(
      '/corkboard/Knowledge/CQRS?by=folders&depth=2',
    );
  });

  it('round-trips through the note route segments', () => {
    const path = 'Area/Ça & Là/x.md';
    expect(notePathFromSegments(corkboardHref(path).split('/').slice(2))).toBe(path);
  });
});

describe('project routes', () => {
  it("builds a project's board and timeline URLs from its name, encoded", () => {
    expect(projectHref('Job search')).toBe('/projects/Job%20search');
    expect(projectTimelineHref('Q4 #1 / v2')).toBe('/projects/Q4%20%231%20%2F%20v2/timeline');
  });

  it('turns the route segment back into the name, decoded or not, composed, and survives a malformed one', () => {
    expect(projectFromSegment('Job%20search')).toBe('Job search');
    expect(projectFromSegment('Job search')).toBe('Job search');
    expect(projectFromSegment('Ide\u0301es')).toBe('Idées');
    expect(projectFromSegment('%%')).toBe('%%');
    expect(projectFromSegment(encodeURIComponent(projectHref('a/b').split('/').pop()!))).not.toContain('/projects');
  });
});
