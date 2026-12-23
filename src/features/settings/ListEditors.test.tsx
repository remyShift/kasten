// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { stubIntersectionObserver } from '@/testing/intersection-observer';
import type { ListKey } from './ListEditor';
import { SettingsForm } from './SettingsForm';

vi.mock('next/navigation', async () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: (await import('@/testing/search-params')).useSearchParams,
}));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  stubIntersectionObserver();
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify({ version: 'v2', restartNeeded: false }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

const copy = fr.settings;

function renderForm(config: Record<string, unknown>) {
  const user = userEvent.setup();
  render(
    <SettingsForm
      config={{ vaultDir: './vault', ...config }}
      version="v1"
      lockedKeys={[]}
      restartNeeded={false}
      plugins={[]}
      pluginsDir="/data/plugins"
      deducedDateFormat={null}
      configPath="/config.json"
    />,
  );
  const list = (name: ListKey) => screen.getByRole('list', { name: copy.lists[name].label });
  const card = (name: ListKey, position: number) => within(within(list(name)).getAllByRole('listitem')[position]!);
  const save = () => user.click(screen.getByRole('button', { name: fr.editor.save }));
  const sent = () => JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).config as Record<string, unknown>;
  return { user, list, card, save, sent };
}

describe('the pinned tabs editor', () => {
  it('pins a folder by its name and its folder, nothing else: its views are set in its project note', async () => {
    const { user, card, save, sent } = renderForm({ projects: { tasksFolder: 'Tâches' } });
    await user.click(screen.getByRole('button', { name: copy.lists['projects.pinned'].add }));
    const tab = card('projects.pinned', 0);
    await user.type(tab.getByLabelText(copy.item.label), 'Candidatures');
    await user.type(tab.getByLabelText(copy.item.folder), 'Projets/Candidatures');
    expect(tab.queryAllByRole('combobox')).toEqual([]);
    expect(tab.queryAllByRole('group')).toEqual([]);
    await save();
    expect(sent().projects).toEqual({
      tasksFolder: 'Tâches',
      pinned: [{ label: 'Candidatures', folder: 'Projets/Candidatures' }],
    });
  });

  it('reorders and removes tabs, and drops the key once none is left', async () => {
    const pinned = [
      { label: 'Jobs', folder: 'Jobs' },
      { label: 'Reading', folder: 'Reading' },
    ];
    const { user, save, sent } = renderForm({ projects: { pinned } });
    await user.click(screen.getByRole('button', { name: copy.lists.moveUp('Reading') }));
    await user.click(screen.getByRole('button', { name: copy.lists.remove('Jobs') }));
    await save();
    expect(sent().projects).toEqual({ pinned: [{ label: 'Reading', folder: 'Reading' }] });
    await user.click(screen.getByRole('button', { name: copy.lists.remove('Reading') }));
    await save();
    expect(sent().projects).toEqual({});
  });

  it('shows in its card a key the config holds that moved to the project note (ADR 0021)', async () => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ issues: [{ path: ['projects', 'pinned', 0, 'followUp'], message: 'Moved to the note' }] }),
        { status: 422 },
      ),
    );
    const pinned = [{ label: 'Jobs', folder: 'Jobs', followUp: { Applied: 7 } }];
    const { user, card, save } = renderForm({ projects: { pinned } });
    await user.type(screen.getByLabelText(copy.fields.owner.label), 'Me');
    await save();
    expect(await card('projects.pinned', 0).findByText('Moved to the note')).toBeTruthy();
  });

  it('shows a refusal in the card of the tab it is about, not at the save button', async () => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ issues: [{ path: ['projects', 'pinned', 0, 'folder'], message: 'Hidden folder' }] }),
        { status: 422 },
      ),
    );
    const { user, card, save } = renderForm({ projects: { pinned: [{ label: 'Jobs', folder: '.jobs' }] } });
    await user.type(screen.getByLabelText(copy.fields.owner.label), 'Me');
    await save();
    expect(await card('projects.pinned', 0).findByText('Hidden folder')).toBeTruthy();
    expect(screen.queryByText('projects.pinned.0.folder')).toBeNull();
  });
});

describe('the drawers and shelves editors', () => {
  it('turns automatic drawers into drawers of your own, and back', async () => {
    const { user, card, save, sent } = renderForm({});
    const auto = screen.getByLabelText(copy.autoDrawers.label);
    expect(auto).toHaveProperty('checked', true);
    await user.click(auto);
    await user.click(screen.getByRole('button', { name: copy.lists.drawers.add }));
    const drawer = card('drawers', 0);
    await user.type(drawer.getByLabelText(copy.item.label), 'Savoir');
    await user.type(drawer.getByLabelText(copy.item.folder), 'Notes Permanentes');
    await user.type(drawer.getByLabelText(copy.item.key), 's');
    await save();
    expect(sent().drawers).toEqual([{ label: 'Savoir', folder: 'Notes Permanentes', key: 's' }]);
    await user.click(screen.getByLabelText(copy.autoDrawers.label));
    await save();
    expect(sent().drawers).toBe('auto');
  });

  it('adds a shelf, its date format left out when empty', async () => {
    const { user, card, save, sent } = renderForm({});
    await user.click(screen.getByRole('button', { name: copy.lists.shelves.add }));
    const shelf = card('shelves', 0);
    await user.type(shelf.getByLabelText(copy.item.label), 'Programmés');
    await user.type(shelf.getByLabelText(copy.item.folder), 'Écriture/Programmés');
    await user.type(shelf.getByLabelText(copy.item.dateFormat), 'D');
    await user.clear(shelf.getByLabelText(copy.item.dateFormat));
    await save();
    expect(sent().shelves).toEqual([{ label: 'Programmés', folder: 'Écriture/Programmés' }]);
  });
});
