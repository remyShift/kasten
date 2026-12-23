// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { indexVault } from '@/testing/temp-vault';
import type { LinkProps } from '@/features/shell/link';
import { Drawer } from './Drawer';
import { drawerView } from './drawer-data';

afterEach(cleanup);

const links = {
  Link: (props: LinkProps) => <a {...props} />,
  noteHref: (path: string) => `#note:${path}`,
  folderHref: (folder: string) => `#folder:${folder}`,
};

async function openDrawer(folder: string) {
  const index = await indexVault({
    'Projects/Site/Launch.md': '',
    'Projects/Site/Copy/Home.md': '',
    'Knowledge/CQRS.md': '',
  });
  const view = drawerView(index, folder);
  if (!view) throw new Error(`no folder ${folder}`);
  render(<Drawer view={view} links={links} copy={sharedMessagesFor('en').drawer} />);
}

const hrefs = (region: HTMLElement) =>
  within(region)
    .getAllByRole('link')
    .map((link) => link.getAttribute('href'));

describe('Drawer', () => {
  it("leads to the drawers, the folder's own and those above it, through the links its caller gives", async () => {
    await openDrawer('Projects/Site');

    const drawers = screen.getByRole('navigation', { name: 'Drawers' });
    expect(hrefs(drawers)).toEqual(expect.arrayContaining(['#folder:', '#folder:Projects', '#folder:Knowledge']));
    expect(within(drawers).getByRole('link', { current: 'page' }).textContent).toContain('Projects');
    expect(hrefs(screen.getByRole('navigation', { name: 'Card path' }))).toEqual([
      '#folder:Projects',
      '#folder:Projects/Site',
    ]);
  });

  it('lists the subfolders and the notes of the folder, each with the colour of its drawer', async () => {
    await openDrawer('Projects/Site');

    expect(screen.getByRole('link', { name: /Copy/ }).getAttribute('href')).toBe('#folder:Projects/Site/Copy');
    const note = screen.getByRole('link', { name: 'Launch' });
    expect(note.getAttribute('href')).toBe('#note:Projects/Site/Launch.md');
    expect(note.style.borderLeftColor).toMatch(/--color-drawer-\d/);
  });

  it('says a folder holds no note of its own, and shows no path at the top of the vault', async () => {
    await openDrawer('');

    expect(screen.getByText('No card right in here.')).toBeTruthy();
    expect(screen.queryByRole('navigation', { name: 'Card path' })).toBeNull();
    expect(screen.getByRole('link', { current: 'page' }).textContent).toContain('The whole vault');
  });
});
