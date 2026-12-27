import GithubSlugger, { slug as slugOf } from 'github-slugger';
import type { PinnedProject, VaultSettings } from '@/settings/settings';
import { decodeSegments } from '@/shared/routes';
import { vaultSegments } from '@/shared/vault-path';

export interface PinnedTab extends PinnedProject {
  slug: string;
  href: string;
}

export function findPinnedTab(settings: VaultSettings, param: string): PinnedTab | null {
  const slug = decodeSegments([param]);
  return pinnedTabs(settings).find((tab) => tab.slug === slug) ?? null;
}

export function pinnedTabs(settings: VaultSettings): PinnedTab[] {
  const slugger = new GithubSlugger();
  return settings.projects.pinned.map((pinned, index) => {
    // Composed (NFC), as the router's address reads back (`decodeSegments`): the slugger can leave a mark decomposed.
    const base = slugOf(pinned.label.normalize('NFC')).normalize('NFC') || String(index + 1);
    const slug = slugger.slug(base).normalize('NFC');
    return { ...pinned, slug, href: `/pinned/${encodeURIComponent(slug)}` };
  });
}

export function pinnedFolder(tab: PinnedTab, segments: string[] | undefined): string | null {
  const below = segments && segments.length > 0 ? decodeSegments(segments) : '';
  if (below === '') return tab.folder;
  return vaultSegments(below) === null ? null : `${tab.folder}/${below}`.normalize('NFC');
}

export function pinnedHref(tab: PinnedTab, folder: string): string {
  const below = folder === tab.folder ? '' : folder.slice(tab.folder.length + 1);
  return below ? `${tab.href}/${below.split('/').map(encodeURIComponent).join('/')}` : tab.href;
}
