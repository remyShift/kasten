// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { LinkProps } from '@/features/shell/link';
import { fr } from '@/shared/i18n/fr';
import { indexVault, type IndexedVault } from '@/testing/temp-vault';
import { Corkboard } from './Corkboard';
import { corkboardView, type Scope } from './corkboard-data';
import { layoutBoard } from './layout';

let vault: IndexedVault;

beforeAll(async () => {
  vault = await indexVault({
    'Knowledge/CQRS.md': '[[Repository]]',
    'Knowledge/Repository.md': '[[Far]]',
    'Knowledge/Far.md': 'The end of the line.',
    'Inbox/idea.md': 'Alone.',
    'Loose.md': '[[CQRS]]',
  });
});
afterEach(cleanup);

const PlainLink = (props: LinkProps) => <a {...props} />;

/** Drawn by a caller that is not the site: its own links, its own way to open one (ADR 0042). */
function drawn(path: string, scope: Scope = { by: 'links', depth: 1 }) {
  const open = vi.fn();
  const view = corkboardView(
    vault,
    { path, scope },
    {
      noteHref: (note) => `#note:${note}`,
      boardHref: (note, { by, depth }) => `#board:${note}:${by}:${depth}`,
      layout: layoutBoard,
    },
  );
  render(<Corkboard view={view!} Link={PlainLink} open={open} />);
  return { open };
}

const hrefOf = (name: string) => screen.getByRole('link', { name }).getAttribute('href');

describe('the corkboard drawn by its caller', () => {
  it('leads where the caller says: the note, both modes, and the steps', () => {
    drawn('Knowledge/CQRS.md');
    expect(screen.getByRole('heading', { level: 1, name: 'CQRS' })).toBeTruthy();
    expect(hrefOf(fr.corkboard.openNote)).toBe('#note:Knowledge/CQRS.md');
    expect(hrefOf(fr.corkboard.mode.folders)).toBe('#board:Knowledge/CQRS.md:folders:1');
    expect(hrefOf(fr.corkboard.wider)).toBe('#board:Knowledge/CQRS.md:links:2');
    expect(hrefOf(fr.corkboard.wholeVault)).toBe('#board:Knowledge/CQRS.md:links:all');
    expect(screen.getByRole('button', { name: fr.corkboard.narrower })).toHaveProperty('disabled', true);
  });

  it('opens a board and a note through the caller', () => {
    const { open } = drawn('Knowledge/CQRS.md');
    const card = screen.getByRole('link', { name: 'Repository, 1 renvoi' });
    fireEvent.click(card, { detail: 0 });
    expect(open).toHaveBeenLastCalledWith('#board:Knowledge/Repository.md:links:1');
    fireEvent.doubleClick(card);
    expect(open).toHaveBeenLastCalledWith('#note:Knowledge/Repository.md');
  });

  it('says which mode and reach it shows, and names the drawers on the board', () => {
    drawn('Knowledge/CQRS.md', { by: 'folders', depth: 1 });
    const modes = screen.getByRole('navigation', { name: fr.corkboard.modeLabel });
    expect(within(modes).getByRole('link', { current: 'page' }).textContent).toBe(fr.corkboard.mode.folders);
    expect(screen.getByText(fr.corkboard.reach.folder('Knowledge'))).toBeTruthy();
    expect(screen.getByText('K · Knowledge')).toBeTruthy();
    expect(screen.queryByText(fr.corkboard.noDrawer)).toBeNull();
  });

  it('explains a note alone on its board instead of how to move between cards', () => {
    drawn('Inbox/idea.md');
    expect(screen.getByText(fr.corkboard.alone)).toBeTruthy();
    expect(screen.queryByText(fr.corkboard.hint)).toBeNull();
  });

  it('puts what steers the board before it, so a narrow page reads in the order it shows', () => {
    drawn('Knowledge/CQRS.md');
    const after = (one: Element, other: Element) =>
      Boolean(one.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
    const board = screen.getByRole('group', { name: fr.corkboard.board('CQRS') });
    expect(after(screen.getByRole('navigation', { name: fr.corkboard.reachLabel }), board)).toBe(true);
    expect(after(board, screen.getByText('K · Knowledge'))).toBe(true);
  });
});
