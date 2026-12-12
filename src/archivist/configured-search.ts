import type Database from 'better-sqlite3';
import type { VaultSettings } from '@/settings/settings';
import { createMcpSemanticSearch, noSemanticSearch, type SemanticSearch } from './semantic-search';

/** The semantic search declared in the settings, or one that finds nothing. */
export function configuredSemanticSearch(settings: VaultSettings, db: Database.Database): SemanticSearch {
  if (!settings.semanticSearch) return noSemanticSearch;
  return createMcpSemanticSearch(
    settings.semanticSearch,
    () => db.prepare('SELECT path FROM notes').pluck().all() as string[],
  );
}
