import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { findPinnedTab, getPinnedData, pickView, pinnedTabs } from './pinned-data';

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

describe('the views of a pinned tab', () => {
  const today = new Date(2026, 11, 12, 10);
  const viewsOf = async (note: string) => {
    const vault = await indexVault(
      { 'Routines/Offers/Offers.md': note, 'Routines/Offers/Acme.md': '---\nstatus: Found\n---\n' },
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers' }]),
    );
    return getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
  };

  it('offers the follow-ups only once the project note sets days for a status', async () => {
    expect((await viewsOf('---\ncolumns:\n  - Found\n---\n')).views).toEqual(['arrivals', 'history']);
    expect((await viewsOf('---\nfollowUp:\n  - "Found: 7"\n---\n')).views).toEqual([
      'arrivals',
      'history',
      'followUps',
    ]);
  });

  it('opens on the view the project note names, the arrivals when it names one the tab does not offer', async () => {
    expect((await viewsOf('---\nview: history\n---\n')).view).toBe('history');
    expect((await viewsOf('---\nview: followUps\n---\n')).view).toBe('arrivals');
    expect((await viewsOf('---\nview: followUps\nfollowUp:\n  - "Found: 7"\n---\n')).view).toBe('followUps');
  });

  it("opens the view the address asks for when the tab offers it, else the tab's own", async () => {
    const pinned = await viewsOf('---\nview: history\n---\n');
    expect(pickView(pinned, 'arrivals')).toBe('arrivals');
    expect(pickView(pinned, undefined)).toBe('history');
    expect(pickView(pinned, 'followUps')).toBe('history');
    expect(pickView(pinned, ['arrivals', 'history'])).toBe('history');
    expect(pickView(pinned, 'toString')).toBe('history');
  });
});

describe('a pinned project', () => {
  const today = new Date(2026, 11, 12, 10);

  it('counts and filters every status of its tasks, past the ten columns a board shows (ADR 0027)', async () => {
    const statuses = Array.from({ length: 11 }, (_, at) => `S${at + 1}`);
    const vault = await indexVault(
      Object.fromEntries(statuses.map((status) => [`Routines/Offers/${status}.md`, offer(status)])),
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers' }]),
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned.columns).toEqual(expect.arrayContaining(statuses));
    expect(pinned.counts.find((count) => count.status === 'S11')?.count).toBe(1);
  });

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

  it('colours each column as its project note picks, else by its position', async () => {
    const vault = await indexVault(
      {
        ...OFFERS,
        'Routines/Offers/Offers.md':
          '---\ncolumns:\n  - Found\n  - Applied\n  - Rejected\ncolors:\n  - "Rejected: red"\n  - "Found: grey"\n---\n',
      },
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers' }]),
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned.colors).toEqual({
      Found: 'var(--color-drawer-5)',
      Applied: 'var(--color-drawer-2)',
      Rejected: 'var(--color-alarm)',
    });
  });

  it('lists the follow-ups due by the rules of its project note', async () => {
    const vault = await indexVault(
      {
        ...OFFERS,
        'Routines/Offers/Offers.md':
          '---\ncolumns:\n  - Found\n  - Applied\n  - Rejected\nfollowUp:\n  - "Applied: 3"\n---\n',
      },
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers' }]),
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
      pinnedConfig([{ label: 'Offers', folder: 'Routines/Offers' }]),
    );
    const pinned = getPinnedData(vault.db, vault.settings, { tab: findPinnedTab(vault.settings, 'offers')!, today });
    expect(pinned).toMatchObject({
      project: null,
      tasks: [],
      followUps: [],
      counts: [],
      columns: ['To do', 'In progress', 'Done'],
      view: 'arrivals',
      views: ['arrivals', 'history'],
    });
    expect(pinned.expectedNote).toBe('Routines/Offers/Offers.md');
  });
});
