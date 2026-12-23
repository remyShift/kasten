// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { sharedMessagesFor } from '@/shared/i18n/shared-messages';
import { indexVault } from '@/testing/temp-vault';
import type { LinkProps } from '@/features/shell/link';
import { Registers, type RegistersProps } from './Registers';
import { getRegistersData } from './registers-data';

afterEach(cleanup);

const today = new Date(2026, 11, 11);
const links = {
  Link: (props: LinkProps) => <a {...props} />,
  noteHref: (path: string) => `#note:${path}`,
  folderHref: (folder: string) => `#folder:${folder}`,
};
const DAYS = new Map([
  ['2026-11-02', 6],
  ['2026-12-10', 3],
]);

async function openRegisters(counted: RegistersProps['counted'], days = DAYS) {
  const index = await indexVault({
    'Projects/Launch.md': '[[CQRS]] and [[Event sourcing]]',
    'Knowledge/CQRS.md': 'words of the note',
  });
  const registers = getRegistersData(index.db, index.settings, { ...index, activity: days, today });
  render(<Registers {...{ registers, links, counted, today }} messages={sharedMessagesFor('en')} />);
}

const region = (name: string | RegExp) => within(screen.getByRole('region', { name }));

describe('Registers', () => {
  it('leads to the notes and the drawers through the links its caller gives', async () => {
    await openRegisters('activity');

    expect(region('Most cited').getByRole('link', { name: 'CQRS' }).getAttribute('href')).toBe(
      '#note:Knowledge/CQRS.md',
    );
    expect(
      region('Inventory by drawer')
        .getByRole('link', { name: /Knowledge/ })
        .getAttribute('href'),
    ).toBe('#folder:Knowledge');
    expect(region('CARDS TO WRITE').getByText('Event sourcing')).toBeTruthy();
  });

  it('counts visits when it is given the notes touched each day', async () => {
    await openRegisters('activity');

    expect(screen.getByRole('group', { name: 'Active days' }).textContent).toContain('2');
    expect(region(/EVERY DAY SINCE/).getByTitle(/: 3 visits$/)).toBeTruthy();
    expect(region(/EVERY DAY SINCE/).getByText(/^37 days without a single visit/)).toBeTruthy();
    expect(region('RECORDS').getAllByText(/6 visits$/)).not.toHaveLength(0);
  });

  it('counts new cards, and never a visit, when it is given the notes created each day', async () => {
    await openRegisters('creations');

    expect(screen.getByRole('group', { name: 'Days with new cards' }).textContent).toContain('2');
    expect(region(/CARDS CREATED SINCE/).getByTitle(/: 3 new cards$/)).toBeTruthy();
    expect(region(/CARDS CREATED SINCE/).getByText(/^37 days without a new card/)).toBeTruthy();
    expect(region('RECORDS').getAllByText(/6 new cards$/)).not.toHaveLength(0);
    expect(document.body.innerHTML).not.toMatch(/visit|active/i);
  });

  it('says what is missing when no day counts any', async () => {
    await openRegisters('creations', new Map());

    expect(region('DATE STAMP').getByText('No card with a date of its own.')).toBeTruthy();
    expect(region('RECORDS').getByText('No records yet: nothing stamped.')).toBeTruthy();
  });
});
