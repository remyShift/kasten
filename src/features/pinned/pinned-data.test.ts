import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { findPinnedTab, getPinnedData, pickView, pinnedTabs, pinnedViews } from './pinned-data';

const offer = (status: string, history: string[] = [], extra = '') =>
  `---\nstatus: ${status}\n${extra}${history.length ? `history:\n${history.map((entry) => `  - ${entry}\n`).join('')}` : ''}---\nBody`;

const OFFERS = {
  'Routines/Offers/Offers.md': '---\ncolumns:\n  - Found\n  - Applied\n  - Rejected\n---\n',
  'Routines/Offers/Acme.md': offer('Applied', ['2026-12-08 Found', '2026-12-09 Applied'], 'company: Acme\n'),
  'Routines/Offers/Globex.md': offer('Found', ['2026-12-10 Found']),
  'Routines/Offers/Initech.md': offer('Applied'),
};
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
    expect(findPinnedTab(settings, tabs[2].href.slice('/pinned/'.length))?.folder).toBe('C');
  });

  it('finds a tab from its own address when its label was written decomposed (NFD)', async () => {
    const { settings } = await indexVault(
      {},
      pinnedConfig([{ label: 'Lectures à faire'.normalize('NFD'), folder: 'Reading' }]),
    );
    const [tab] = pinnedTabs(settings);
    expect(tab.href).toBe('/pinned/lectures-%C3%A0-faire');
    expect(findPinnedTab(settings, tab.href.slice('/pinned/'.length))?.folder).toBe('Reading');
  });
});

describe('the views of a pinned tab', () => {
  it('offers the follow-ups only once the tab sets days for a status', async () => {
    const { settings } = await indexVault(
      {},
      pinnedConfig([
        { label: 'A', folder: 'A' },
        { label: 'B', folder: 'B', view: 'followUps', followUp: { Applied: 7 } },
      ]),
    );
    const [plain, chasing] = pinnedTabs(settings);
    expect(pinnedViews(plain)).toEqual(['arrivals', 'history']);
    expect(pinnedViews(chasing)).toEqual(['arrivals', 'history', 'followUps']);
  });

  it("opens the view the address asks for when the tab offers it, else the tab's own", async () => {
    const { settings } = await indexVault({}, pinnedConfig([{ label: 'A', folder: 'A', view: 'history' }]));
    const [tab] = pinnedTabs(settings);
    expect(pickView(tab, 'arrivals')).toBe('arrivals');
    expect(pickView(tab, undefined)).toBe('history');
    expect(pickView(tab, 'followUps')).toBe('history');
    expect(pickView(tab, ['arrivals', 'history'])).toBe('history');
    expect(pickView(tab, 'toString')).toBe('history');
  });
});

describe('a pinned project', () => {
  const today = new Date(2026, 11, 12, 10);

  it('reads its folder as a project, each task with the day its note was modified and its raw status', async () => {
    const vault = await indexVault(
      { ...OFFERS, 'Routines/Offers/Numbered.md': '---\nstatus: 2\n---\n' },
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers' }]),
      { 'Routines/Offers/Initech.md': new Date(2026, 11, 5, 12) },
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned.project).toMatchObject({
      name: 'Offers',
      folder: 'Routines/Offers',
      note: 'Routines/Offers/Offers.md',
      noteHref: '/notes/Routines/Offers/Offers',
    });
    expect(pinned.columns).toEqual(['Found', 'Applied', 'Rejected', '2']);
    expect(pinned.tasks.find((task) => task.title === 'Initech')).toMatchObject({
      path: 'Routines/Offers/Initech.md',
      href: '/notes/Routines/Offers/Initech',
      modified: '2026-12-05',
      rawStatus: 'Applied',
    });
    expect(pinned.tasks.find((task) => task.title === 'Numbered')).toMatchObject({ status: '2', rawStatus: 2 });
    expect(pinned.counts).toEqual([
      { status: 'Found', count: 1 },
      { status: 'Applied', count: 2 },
      { status: 'Rejected', count: 0 },
      { status: '2', count: 1 },
    ]);
  });

  it('colours each column as the tab picks, else by its position', async () => {
    const vault = await indexVault(
      OFFERS,
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers', colors: { Rejected: 'red', Found: 'grey' } }]),
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned.colors).toEqual({
      Found: 'var(--color-drawer-5)',
      Applied: 'var(--color-drawer-2)',
      Rejected: 'var(--color-alarm)',
    });
  });

  it('lists the follow-ups due by the rules of its tab', async () => {
    const vault = await indexVault(
      OFFERS,
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers', followUp: { Applied: 3 } }]),
      {
        'Routines/Offers/Initech.md': new Date(2026, 11, 11, 12),
      },
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned.followUps.map((followUp) => [followUp.task.title, followUp.since, followUp.days])).toEqual([
      ['Acme', '2026-12-09', 3],
    ]);
  });

  it('has no project when its folder holds no note yet', async () => {
    const vault = await indexVault(
      { 'Inbox/Idea.md': 'x' },
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers', followUp: { Applied: 3 } }]),
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned).toMatchObject({
      project: null,
      tasks: [],
      followUps: [],
      counts: [],
      columns: ['To do', 'In progress', 'Done'],
    });
    expect(pinned.expectedNote).toBe('Routines/Offers/Offers.md');
  });
});
