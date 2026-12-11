import { describe, expect, it } from 'vitest';
import { autoDrawers, drawerOf, toDrawers } from './drawers';

describe('autoDrawers', () => {
  it('creates one drawer per top-level folder, biggest first, ignoring root files', () => {
    const drawers = autoDrawers(['Knowledge/a.md', 'Knowledge/b/c.md', 'Journal/d.md', 'Index.md']);
    expect(drawers).toEqual([
      { id: 'Knowledge', label: 'Knowledge', key: 'K', folder: 'Knowledge' },
      { id: 'Journal', label: 'Journal', key: 'J', folder: 'Journal' },
    ]);
  });
});

describe('drawerOf', () => {
  const drawers = toDrawers([
    { label: 'Notes', folder: 'Notes' },
    { label: 'Code', folder: 'Notes/Code', key: 'C' },
  ]);

  it('picks the most specific drawer', () => {
    expect(drawerOf('Notes/Code/CQRS.md', drawers)).toBe('Notes/Code');
    expect(drawerOf('Notes/Life/day.md', drawers)).toBe('Notes');
  });

  it('does not match a sibling folder sharing a prefix', () => {
    expect(drawerOf('Notes Archive/x.md', drawers)).toBeNull();
  });

  it('returns null outside every drawer', () => {
    expect(drawerOf('Index.md', drawers)).toBeNull();
  });
});
