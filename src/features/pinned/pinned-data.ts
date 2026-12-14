import GithubSlugger, { slug as slugOf } from 'github-slugger';
import type { PinnedProject, VaultSettings } from '@/settings/settings';
import { decodeSegments } from '@/shared/routes';
import { vaultSegments } from '@/shared/vault-path';

/**
 * A pinned tab (ADR 0012) is a drawer of its folder (ADR 0031): it opens the folder and those under
 * it, never one above. What a job search makes of the folder is a plugin's.
 */
export interface PinnedTab extends PinnedProject {
  slug: string;
  href: string;
}

/** The router may give the address encoded or not. */
export function findPinnedTab(settings: VaultSettings, param: string): PinnedTab | null {
  const slug = decodeSegments([param]);
  return pinnedTabs(settings).find((tab) => tab.slug === slug) ?? null;
}

export function pinnedTabs(settings: VaultSettings): PinnedTab[] {
  const slugger = new GithubSlugger();
  return settings.projects.pinned.map((pinned, index) => {
    // A label that makes no slug (only punctuation) takes its position. Composed (NFC), as the
    // router's address reads back (`decodeSegments`): the slugger can leave a mark decomposed.
    const base = slugOf(pinned.label.normalize('NFC')).normalize('NFC') || String(index + 1);
    const slug = slugger.slug(base).normalize('NFC');
    return { ...pinned, slug, href: `/pinned/${encodeURIComponent(slug)}` };
  });
}

/** The folder the rest of the address names under the tab's, or null for one the tab cannot open. */
export function pinnedFolder(tab: PinnedTab, segments: string[] | undefined): string | null {
  const below = segments && segments.length > 0 ? decodeSegments(segments) : '';
  if (below === '') return tab.folder;
  return vaultSegments(below) === null ? null : `${tab.folder}/${below}`.normalize('NFC');
}

export function pinnedHref(tab: PinnedTab, folder: string): string {
  const below = folder === tab.folder ? '' : folder.slice(tab.folder.length + 1);
  return below ? `${tab.href}/${below.split('/').map(encodeURIComponent).join('/')}` : tab.href;
}

/** From the tab down to a folder under it; empty at the tab's own folder. */
export function pinnedBreadcrumb(tab: PinnedTab, folder: string): { name: string; href: string }[] {
  if (folder === tab.folder) return [];
  const names = folder.slice(tab.folder.length + 1).split('/');
  return [
    { name: tab.label, href: tab.href },
    ...names.map((name, at) => ({
      name,
      href: pinnedHref(tab, `${tab.folder}/${names.slice(0, at + 1).join('/')}`),
    })),
  ];
}
