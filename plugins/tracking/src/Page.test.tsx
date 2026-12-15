// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PluginProvider } from './context';
import { fr } from './i18n/fr';
import type { Kasten } from './kasten';
import { trackingOf, type Listing } from './model';
import { Page } from './Page';
import type { Properties } from './vault-types';

const TODAY = new Date(2026, 11, 12, 9);
const note = (title: string, properties: Properties) => ({
  path: `Clients/${title}.md`,
  title,
  properties,
  modified: TODAY.getTime(),
});

afterEach(cleanup);

function renderPage(listing: Listing) {
  const request = vi.fn().mockResolvedValue({ status: 200, body: null });
  const kasten = { init: { locale: 'fr', settings: { folder: 'Clients', tabLabel: 'Clients' } }, request };
  const page = (read: Listing) => (
    <PluginProvider plugin={{ kasten: kasten as unknown as Kasten, messages: fr, reload: async () => {} }}>
      <Page tracking={trackingOf(read, 'Clients', TODAY)} today={TODAY} />
    </PluginProvider>
  );
  const { rerender } = render(page(listing));
  return { request, user: userEvent.setup(), readAgain: (next: Listing) => rerender(page(next)) };
}

describe('Page', () => {
  it('says how many notes it leaves out, and opens the one picked', async () => {
    const { request, user } = renderPage({
      statuses: ['Lead'],
      notes: [note('Ana', { status: 'Lead' }), note('Bo', { statut: 'Lead' }), note('Cleo', {})],
    });
    await user.click(screen.getByText(fr.pinned.withoutStatus(2)));
    await user.click(screen.getByRole('link', { name: 'Bo' }));
    expect(request).toHaveBeenCalledWith({ type: 'openNote', path: 'Clients/Bo.md' });
  });

  it('lists the notes without a status when the folder has no task at all', () => {
    renderPage({ statuses: ['Lead'], notes: [note('Bo', { statut: 'Lead' })] });
    expect(screen.getByText(fr.pinned.noTasks)).toBeTruthy();
    expect(screen.getByText(fr.pinned.withoutStatus(1))).toBeTruthy();
  });

  it('says nothing of it when every note has its status', () => {
    renderPage({ statuses: ['Lead'], notes: [note('Ana', { status: 'Lead' })] });
    expect(screen.queryByText(fr.pinned.withoutStatusHint)).toBeNull();
  });

  it('keeps filtering by a default column once its last task has moved away', async () => {
    const statuses = ['To do', 'In progress', 'Done'];
    const { user, readAgain } = renderPage({ statuses, notes: [note('Ana', { status: 'To do' })] });
    const filter = () => screen.getByRole('combobox', { name: fr.pinned.statusFilter });
    await user.selectOptions(filter(), 'To do');
    readAgain({ statuses, notes: [note('Ana', { status: 'In progress' })] });
    expect(filter()).toHaveProperty('value', 'To do');
    expect(screen.getByText(fr.pinned.noMatch)).toBeTruthy();
  });

  it('filters by the statuses counted, and moves a task to any', () => {
    renderPage({ statuses: ['To do', 'In progress', 'Done', 'Lead'], notes: [note('Ana', { status: 'Lead' })] });
    const options = (name: string) =>
      within(screen.getByRole('combobox', { name }))
        .getAllByRole('option')
        .map((option) => option.textContent);
    expect(options(fr.pinned.statusFilter)).toEqual([fr.pinned.allStatuses, 'Lead']);
    expect(options(fr.pinned.statusOf('Ana'))).toEqual(['To do', 'In progress', 'Done', 'Lead']);
  });
});
