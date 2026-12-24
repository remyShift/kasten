import { pluck, type Database, selectOne } from '@/vault-index/sqlite';
import { readFile, stat } from 'node:fs/promises';
import { contentVersion } from '@/authoring/writer';
import { resolveVaultPath } from '@/shared/resolve-vault-path';
import { splitNote } from '@/vault-index/frontmatter';
import { backlinks, outgoing, type NoteRef } from '@/vault-index/graph-queries';

export interface NoteView {
  path: string;
  title: string;
  folder: string;
  drawer: string | null;
  words: number;
  tags: string[];
  modifiedAt: Date;
  /** Markdown without the frontmatter, read from disk (the index may lag a few hundred ms behind). */
  body: string;
  /** The note's Version as read, which a tick on the page is checked against (ADR 0024). */
  version: string;
  backlinks: NoteRef[];
  outgoing: NoteRef[];
  unresolved: string[];
}

function tagsOf(frontmatter: Record<string, unknown> | null): string[] {
  const tags = frontmatter?.tags;
  if (Array.isArray(tags)) return tags.map(String);
  if (typeof tags === 'string') return tags.split(/[,\s]+/).filter(Boolean);
  return [];
}

/** A note of the index read from disk, or null when it is not indexed or its path is not safe. */
export async function noteView(db: Database, vaultDir: string, path: string): Promise<NoteView | null> {
  const row = selectOne<{ path: string; title: string; folder: string; drawer: string | null; words: number }>(
    db.prepare('SELECT path, title, folder, drawer, words FROM notes WHERE path = ?'),
    path,
  );
  if (!row) return null;
  const absolute = resolveVaultPath(vaultDir, path);
  if (!absolute) return null;

  const [bytes, info] = await Promise.all([readFile(absolute), stat(absolute)]);
  const { frontmatter, body } = splitNote(bytes.toString('utf8'));
  const unresolved = pluck(
    db.prepare(
      'SELECT DISTINCT target FROM links WHERE src = ? AND target_path IS NULL AND embed = 0 ORDER BY target COLLATE NOCASE',
    ),
  ).all(path) as string[];

  return {
    ...row,
    tags: tagsOf(frontmatter),
    modifiedAt: info.mtime,
    body,
    version: contentVersion(bytes),
    backlinks: backlinks(db, path),
    outgoing: outgoing(db, path),
    unresolved,
  };
}
