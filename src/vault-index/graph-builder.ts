import matter from 'gray-matter';
import { drawerOf, type Drawer } from './drawers';
import { createLinkResolver } from './link-resolver';
import { countWords, folderOf, titleOf } from './note-meta';
import { extractWikilinks } from './wikilinks';
import { readProperties, type Properties } from './frontmatter';

export interface SourceFile {
  relativePath: string;
  raw: string;
  mtimeMs: number;
}

export interface NoteRecord {
  path: string;
  title: string;
  folder: string;
  drawer: string | null;
  words: number;
  mtimeMs: number;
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
  const resolve = createLinkResolver(files.map((f) => f.relativePath));
  const notes: NoteRecord[] = [];
  const links = new Map<string, LinkRecord[]>();
  for (const file of files) {
    const { content } = matter(file.raw);
    notes.push({
      path: file.relativePath,
      title: titleOf(file.relativePath),
      folder: folderOf(file.relativePath),
      drawer: drawerOf(file.relativePath, drawers),
      words: countWords(content),
      mtimeMs: file.mtimeMs,
      body: content,
      properties: readProperties(file.raw),
    });
    links.set(
      file.relativePath,
      extractWikilinks(content).map((l) => ({ target: l.target, targetPath: resolve(l.target, file.relativePath), embed: l.embed })),
    );
  }
  return { notes, links };
}
