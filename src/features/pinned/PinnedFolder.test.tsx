// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { LinkProps } from '@/features/shell/link';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { indexVault } from '@/testing/temp-vault';
import { PinnedFolder } from './PinnedFolder';
import { pinnedView } from './pinned-view';

afterEach(cleanup);

const links = {
  Link: (props: LinkProps) => <a {...props} />,
  noteHref: (path: string) => `#note:${path}`,
  folderHref: (folder: string) => `#folder:${folder}`,
};

async function openTab(folder: string, notes: Record<string, string>) {
  const view = pinnedView(await indexVault(notes), { label: 'Reading list', folder: 'Reading' }, folder);
  if (!view) throw new Error(`nothing at ${folder}`);
  render(<PinnedFolder view={view} links={links} messages={sharedMessagesFor('en')} />);
}

describe('PinnedFolder', () => {
  it('is titled by the tab, and leads to its notes and subfolders through the links its caller gives', async () => {
    await openTab('Reading', { 'Reading/Memex.md': '', 'Reading/Later/Ada.md': '' });

    expect(screen.getByRole('heading', { level: 1, name: 'Reading list' })).toBeTruthy();
    expect(screen.getByText('FOLDER · Reading')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Memex' }).getAttribute('href')).toBe('#note:Reading/Memex.md');
    expect(screen.getByRole('link', { name: /Later/ }).getAttribute('href')).toBe('#folder:Reading/Later');
    expect(screen.queryByRole('navigation')).toBeNull();
  });

  it('shows the way back up to the tab, the folder shown being the current one', async () => {
    await openTab('Reading/Later', { 'Reading/Later/Ada.md': '' });

    const path = within(screen.getByRole('navigation', { name: 'Card path' }));
    expect(path.getByRole('link', { name: 'Reading list' }).getAttribute('href')).toBe('#folder:Reading');
    expect(path.getByRole('link', { current: 'page' }).textContent).toBe('Later');
  });

  it('says its folder holds no note yet', async () => {
    await openTab('Reading', {});
    expect(screen.getByText('The folder Reading holds no note yet.')).toBeTruthy();
  });
});
