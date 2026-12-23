import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { pinnedView } from './pinned-view';

const TAB = { label: 'Job search', folder: 'Routines/Offers' };

const opened = async (folder: string, notes: Record<string, string>) =>
  pinnedView(await indexVault(notes), TAB, folder);

describe('what a pinned tab shows of its folder (ADR 0031)', () => {
  const NOTES = { 'Routines/Offers/Acme.md': '', 'Routines/Offers/Archive/2026/Old.md': '', 'Routines/Daily.md': '' };

  it('is the notes and the subfolders of its folder, with no path above it', async () => {
    const view = await opened('Routines/Offers', NOTES);
    expect(view).toMatchObject({ label: 'Job search', folder: 'Routines/Offers', breadcrumb: [] });
    expect(view?.contents?.notes.map(({ title }) => title)).toEqual(['Acme']);
    expect(view?.contents?.subfolders.map(({ folder }) => folder)).toEqual(['Routines/Offers/Archive']);
  });

  it('names the way down from the tab, under its label', async () => {
    const view = await opened('Routines/Offers/Archive/2026', NOTES);
    expect(view?.breadcrumb).toEqual([
      { name: 'Job search', folder: 'Routines/Offers' },
      { name: 'Archive', folder: 'Routines/Offers/Archive' },
      { name: '2026', folder: 'Routines/Offers/Archive/2026' },
    ]);
  });

  it('is there without contents while its own folder holds no note', async () => {
    expect(await opened('Routines/Offers', { 'Home.md': '' })).toMatchObject({ contents: null, breadcrumb: [] });
  });

  it.each(['Routines/Offers/Gone', 'Routines', 'Routines/Offers 2', ''])(
    'is nothing for a folder that holds no note, or is not under its own: %j',
    async (folder) => {
      expect(await opened(folder, { ...NOTES, 'Routines/Offers 2/Other.md': '' })).toBeNull();
    },
  );
});
