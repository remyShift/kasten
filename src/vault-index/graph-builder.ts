import { drawerOf, type Drawer } from './drawers';
import { createLinkResolver, type LinkResolver } from './link-resolver';
import { countWords, folderOf, titleOf } from './note-meta';
import { extractWikilinks } from './wikilinks';
import { propertiesOf, splitNote, type Properties } from './frontmatter';

export interface SourceFile {
  relativePath: string;
  raw: string;
  mtimeMs: number;
  /** When the file was created, as the file system knows it: the fallback for a note's creation day. */
  birthtimeMs: number;
}

export interface NoteRecord {
  path: string;
  title: string;
  folder: string;
  drawer: string | null;
  words: number;
  mtimeMs: number;
  birthtimeMs: number;
  body: string;
  properties: Properties;
}

export interface LinkRecord {
  target: string;
  targetPath: string | null;
  embed: boolean;
}

export interface Graph {
  notes: NoteRecord[];
  links: Map<string, LinkRecord[]>;
}

export function buildGraph(files: SourceFile[], drawers: Drawer[]): Graph {
  const resolve = createLinkResolver(files.map((file) => file.relativePath));
  const notes = files.map((file) => noteOf(file, drawers));
  const links = new Map(notes.map((note) => [note.path, linksOf(note, resolve)]));
  return { notes, links };
}

export function noteOf(file: SourceFile, drawers: Drawer[]): NoteRecord {
  const { frontmatter, body } = splitNote(file.raw);
  return {
    path: file.relativePath,
    title: titleOf(file.relativePath),
    folder: folderOf(file.relativePath),
    drawer: drawerOf(file.relativePath, drawers),
    words: countWords(body),
    mtimeMs: file.mtimeMs,
    birthtimeMs: file.birthtimeMs,
    body,
    // A frontmatter that cannot be read gives no properties.
    properties: propertiesOf(frontmatter ?? {}),
  };
}

export function linksOf(note: NoteRecord, resolve: LinkResolver): LinkRecord[] {
  return extractWikilinks(note.body).map((link) => ({
    target: link.target,
    targetPath: resolve(link.target, note.path),
    embed: link.embed,
  }));
}
