import { pluck, type Database } from '@/vault-index/sqlite';
import type { VaultSettings } from '@/settings/settings';
import { createMcpSemanticSearch, noSemanticSearch, type SemanticSearch } from './semantic-search';

export function configuredSemanticSearch(settings: VaultSettings, db: Database): SemanticSearch {
  if (!settings.semanticSearch) return noSemanticSearch;
  return createMcpSemanticSearch(
    settings.semanticSearch,
    () => pluck(db.prepare('SELECT path FROM notes')).all() as string[],
  );
}
