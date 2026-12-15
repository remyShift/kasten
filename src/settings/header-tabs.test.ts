import { describe, expect, it } from 'vitest';
import { arrangedTabs, pinnedTabId, pluginTabId, SECTION_TABS } from './header-tabs';

const tab = (id: string) => ({ id });
const ids = (tabs: { id: string; hidden: boolean }[]) => tabs.map(({ id, hidden }) => (hidden ? `(${id})` : id));
const ALL = [...SECTION_TABS.map(tab), tab('pinned:Reading'), tab('plugin:candidatures')];

describe('the header tabs, in the order and with the hidden ones the config gives (ADR 0032)', () => {
  it('keeps their own order, all shown, when the config says nothing', () => {
    expect(ids(arrangedTabs(ALL, { order: [], hidden: [] }))).toEqual([
      'desk',
      'drawer',
      'corkboard',
      'projects',
      'archivist',
      'registers',
      'pinned:Reading',
      'plugin:candidatures',
    ]);
  });

  it('puts the tabs the order names first, in its order, and the others after them in their own order', () => {
    const layout = { order: ['plugin:candidatures', 'projects', 'desk'], hidden: [] };
    expect(ids(arrangedTabs(ALL, layout))).toEqual([
      'plugin:candidatures',
      'projects',
      'desk',
      'drawer',
      'corkboard',
      'archivist',
      'registers',
      'pinned:Reading',
    ]);
  });

  it('marks the hidden tabs, named in the order or not', () => {
    const layout = { order: ['registers', 'desk'], hidden: ['desk', 'plugin:candidatures'] };
    expect(ids(arrangedTabs(ALL, layout))).toEqual([
      'registers',
      '(desk)',
      'drawer',
      'corkboard',
      'projects',
      'archivist',
      'pinned:Reading',
      '(plugin:candidatures)',
    ]);
  });

  it('skips the ids of tabs that are gone, a folder unpinned or a plugin deactivated', () => {
    const layout = { order: ['pinned:Gone', 'registers', 'plugin:old'], hidden: ['pinned:Gone'] };
    expect(ids(arrangedTabs([tab('desk'), tab('registers')], layout))).toEqual(['registers', 'desk']);
  });

  it('keeps two tabs on the same folder together, at the place of their id', () => {
    const tabs = [tab('desk'), { id: 'pinned:A', n: 1 }, tab('registers'), { id: 'pinned:A', n: 2 }];
    const arranged = arrangedTabs(tabs, { order: ['pinned:A', 'desk'], hidden: [] });
    expect(arranged.map(({ id }) => id)).toEqual(['pinned:A', 'pinned:A', 'desk', 'registers']);
  });

  it('reads an id named twice in the order at its first place', () => {
    expect(
      ids(arrangedTabs([tab('desk'), tab('registers')], { order: ['registers', 'desk', 'registers'], hidden: [] })),
    ).toEqual(['registers', 'desk']);
  });
});

describe('the id of a tab', () => {
  it('names a pinned tab by its folder as the index reads it, whatever its slashes or Unicode form', () => {
    expect(pinnedTabId(' /Lectures/À lire/ ')).toBe('pinned:Lectures/À lire');
    expect(pinnedTabId('Lectures/A\u0300 lire')).toBe('pinned:Lectures/\u00c0 lire');
  });

  it('names a plugin tab by the plugin id', () => {
    expect(pluginTabId('candidatures')).toBe('plugin:candidatures');
  });
});
