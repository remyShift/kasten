import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { findPinnedTab, pinnedBreadcrumb, pinnedFolder, pinnedHref, pinnedTabs } from './pinned-data';

const pinnedConfig = (tabs: Record<string, unknown>[]) => ({ projects: { pinned: tabs } });

describe('pinned tabs', () => {
  it('gives each tab an address made from its label, two alike told apart', async () => {
    const { settings } = await indexVault(
      {},
      pinnedConfig([
        { label: 'Job search', folder: 'Routines/Offers' },
        { label: 'Job search', folder: 'Elsewhere' },
        { label: 'Lectures à faire', folder: 'Reading' },
        { label: '!!!', folder: 'Odd' },
      ]),
    );
    expect(pinnedTabs(settings).map((tab) => [tab.slug, tab.href])).toEqual([
      ['job-search', '/pinned/job-search'],
      ['job-search-1', '/pinned/job-search-1'],
      ['lectures-à-faire', '/pinned/lectures-%C3%A0-faire'],
      ['4', '/pinned/4'],
    ]);
    expect(findPinnedTab(settings, 'job-search-1')?.folder).toBe('Elsewhere');
    expect(findPinnedTab(settings, 'lectures-%C3%A0-faire')?.label).toBe('Lectures à faire');
    expect(findPinnedTab(settings, 'nope')).toBeNull();
  });

  it('numbers tabs whose label makes no slug by their position, and composes what the slugger leaves decomposed', async () => {
    const { settings } = await indexVault(
      {},
      pinnedConfig([
        { label: '!!!', folder: 'A' },
        { label: '???', folder: 'B' },
        { label: 'Cafe!\u0301', folder: 'C' },
      ]),
    );
    const tabs = pinnedTabs(settings);
    expect(tabs.map((tab) => tab.slug)).toEqual(['1', '2', 'café']);
    expect(findPinnedTab(settings, tabs[2]!.href.slice('/pinned/'.length))?.folder).toBe('C');
  });

  it('finds a tab from its own address when its label was written decomposed (NFD)', async () => {
    const { settings } = await indexVault(
      {},
      pinnedConfig([{ label: 'Lectures à faire'.normalize('NFD'), folder: 'Reading' }]),
    );
    const [tab] = pinnedTabs(settings);
    expect(tab?.href).toBe('/pinned/lectures-%C3%A0-faire');
    expect(findPinnedTab(settings, tab!.href.slice('/pinned/'.length))?.folder).toBe('Reading');
  });
});

describe('the folder a pinned tab opens (ADR 0031)', () => {
  const tabOf = async () => {
    const { settings } = await indexVault({}, pinnedConfig([{ label: 'Job search', folder: 'Routines/Offers' }]));
    return pinnedTabs(settings)[0]!;
  };

  it('is its own folder, or one under it named by the rest of the address', async () => {
    const tab = await tabOf();
    expect(pinnedFolder(tab, undefined)).toBe('Routines/Offers');
    expect(pinnedFolder(tab, ['Archive', '2026'])).toBe('Routines/Offers/Archive/2026');
    expect(pinnedFolder(tab, ['R%C3%A9ponses'])).toBe('Routines/Offers/Réponses'.normalize('NFC'));
  });

  it('is never a folder above it or a hidden one, however the address is written', async () => {
    const tab = await tabOf();
    for (const segments of [['..'], ['Archive', '..', '..'], ['.private'], ['%2E%2E'], ['a%2F..%2F..']]) {
      expect(pinnedFolder(tab, segments), segments.join('/')).toBeNull();
    }
  });

  it('links each folder under it within the tab, and names the way down from the tab', async () => {
    const tab = await tabOf();
    expect(pinnedHref(tab, 'Routines/Offers')).toBe('/pinned/job-search');
    expect(pinnedHref(tab, 'Routines/Offers/Réponses reçues')).toBe('/pinned/job-search/R%C3%A9ponses%20re%C3%A7ues');
    expect(pinnedBreadcrumb(tab, 'Routines/Offers/Archive/2026')).toEqual([
      { name: 'Job search', href: '/pinned/job-search' },
      { name: 'Archive', href: '/pinned/job-search/Archive' },
      { name: '2026', href: '/pinned/job-search/Archive/2026' },
    ]);
    expect(pinnedBreadcrumb(tab, 'Routines/Offers')).toEqual([]);
  });
});
