import type { ProjectsSource } from '@/features/projects/projects-data';
import type { VaultAccess } from '@/authoring/vault-access';
import type { IndexedVault } from './temp-vault';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { siteVault } from '@/authoring/site-vault';

/** What the project pages of an indexed temporary vault are worked out from, as on the site. */
export function projectsSourceOf(
  { db, settings }: IndexedVault,
  vault: VaultAccess = siteVault(settings.vaultDir),
): ProjectsSource {
  return { db, settings, vault, hasFile: (path) => existsSync(join(settings.vaultDir, path)) };
}
