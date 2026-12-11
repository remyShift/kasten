import type Database from 'better-sqlite3';
import { noteHref } from '@/shared/routes';
import { HIT_END, HIT_START, searchText } from '@/vault-index/graph-queries';

export interface SnippetPart {
  text: string;
  hit: boolean;
}

export interface SearchResult {
  path: string;
  title: string;
  href: string;
  snippet: SnippetPart[];
}

/** Splits an FTS snippet into plain and highlighted parts. */
export function snippetParts(snippet: string): SnippetPart[] {
  return snippet
    .split(new RegExp(`(${HIT_START}[^${HIT_END}]*${HIT_END})`))
    .filter(Boolean)
    .map((part) => (part.startsWith(HIT_START) ? { text: part.slice(1, -1), hit: true } : { text: part, hit: false }));
}

export function searchResults(db: Database.Database, query: string, limit = 12): SearchResult[] {
  return searchText(db, query, limit).map((r) => ({
    path: r.path,
    title: r.title,
    href: noteHref(r.path),
    snippet: snippetParts(r.snippet),
  }));
}
