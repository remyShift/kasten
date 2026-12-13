// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { SearchDialog } from './SearchDialog';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  // jsdom has no modal dialogs: opening one only needs to show it.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  document.body.innerHTML = '';
});

// Looked up by its label: a closed dialog has no accessible name to query by role.
const searchDialog = () => document.querySelector(`dialog[aria-label="${fr.search.label}"]`) as HTMLDialogElement;

describe('the search dialog while no vault is open (ADR 0023)', () => {
  it('shows no result when the search answers an error, instead of failing on its body', async () => {
    fetchMock.mockResolvedValue(Response.json({ error: 'no vault is open yet' }, { status: 503 }));
    render(<SearchDialog />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Cherche une fiche/ }));
    await user.type(screen.getByRole('combobox'), 'cqrs');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(await screen.findByText(fr.search.empty)).toBeTruthy();
    expect(screen.queryAllByRole('option')).toEqual([]);
  });

  it('does not open over another modal dialog, such as the vault dialog', () => {
    const other = document.createElement('dialog');
    document.body.append(other);
    other.showModal();
    render(<SearchDialog />);
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(searchDialog().open).toBe(false);

    other.open = false;
    fireEvent.keyDown(window, { key: 'k', metaKey: true });
    expect(searchDialog().open).toBe(true);
  });
});
