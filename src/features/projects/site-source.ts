import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { siteVault } from '@/authoring/site-vault';
import { getIndex } from '@/vault-index/index-service';
import type { ProjectsSource } from './projects-data';

export function siteSource(): ProjectsSource {
  const { db, settings } = getIndex();
  return {
    db,
    settings,
    vault: siteVault(settings.vaultDir),
    hasFile: (path) => existsSync(join(settings.vaultDir, path)),
  };
}
