import { drawerOf, type Drawer } from './drawers';
import { createLinkResolver } from './link-resolver';
import { countWords, folderOf, titleOf } from './note-meta';
import { extractWikilinks } from './wikilinks';
import { propertiesOf, splitNote, type Properties } from './frontmatter';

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
    const { frontmatter, body } = splitNote(file.raw);
    notes.push({
      path: file.relativePath,
      title: titleOf(file.relativePath),
      folder: folderOf(file.relativePath),
      drawer: drawerOf(file.relativePath, drawers),
      words: countWords(body),
      mtimeMs: file.mtimeMs,
      body,
      // A frontmatter that cannot be read gives no properties.
      properties: propertiesOf(frontmatter ?? {}),
    });
    links.set(
      file.relativePath,
      extractWikilinks(body).map((l) => ({
        target: l.target,
        targetPath: resolve(l.target, file.relativePath),
        embed: l.embed,
      })),
    );
  }
  return { notes, links };
}
