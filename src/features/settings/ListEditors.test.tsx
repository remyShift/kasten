// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import type { ListKey } from './ListEditor';
import { SettingsForm } from './SettingsForm';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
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
      configPath="/config.json"
    />,
  );
  const list = (name: ListKey) => screen.getByRole('list', { name: copy.lists[name].label });
  const card = (name: ListKey, position: number) => within(within(list(name)).getAllByRole('listitem')[position]);
  const save = () => user.click(screen.getByRole('button', { name: fr.editor.save }));
  const sent = () => JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).config as Record<string, unknown>;
  return { user, list, card, save, sent };
}

describe('the pinned tabs editor', () => {
  it('pins a folder with its view, its follow-up days and its status colours', async () => {
    const { user, card, save, sent } = renderForm({ projects: { tasksFolder: 'Tâches' } });
    await user.click(screen.getByRole('button', { name: copy.lists['projects.pinned'].add }));
    const tab = card('projects.pinned', 0);
    await user.type(tab.getByLabelText(copy.item.label), 'Candidatures');
    await user.type(tab.getByLabelText(copy.item.folder), 'Projets/Candidatures');
    await user.selectOptions(tab.getByLabelText(copy.item.view), fr.pinned.views.followUps);

    const followUp = within(tab.getByRole('group', { name: copy.item.followUp }));
    await user.click(followUp.getByRole('button', { name: copy.item.addStatus }));
    await user.type(followUp.getByLabelText(copy.item.status), 'Postulé');
    await user.type(followUp.getByLabelText(copy.item.days('Postulé')), '7');

    const colors = within(tab.getByRole('group', { name: copy.item.colors }));
    await user.click(colors.getByRole('button', { name: copy.item.addStatus }));
    await user.type(colors.getByLabelText(copy.item.status), 'Refus');
    await user.selectOptions(colors.getByLabelText(copy.item.color('Refus')), copy.colors.red);

    await save();
    expect(sent().projects).toEqual({
      tasksFolder: 'Tâches',
      pinned: [
        {
          label: 'Candidatures',
          folder: 'Projets/Candidatures',
          view: 'followUps',
          followUp: { Postulé: 7 },
          colors: { Refus: 'red' },
        },
      ],
    });
  });

  it('reorders and removes tabs, and drops the key once none is left', async () => {
    const pinned = [
      { label: 'Jobs', folder: 'Jobs', followUp: { Applied: 7 } },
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

  it('keeps a status renamed in its place, and forgets one removed', async () => {
    const pinned = [{ label: 'Jobs', folder: 'Jobs', colors: { Found: 'blue', Applied: 'orange' } }];
    const { user, card, save, sent } = renderForm({ projects: { pinned } });
    const colors = within(card('projects.pinned', 0).getByRole('group', { name: copy.item.colors }));
    const [found] = colors.getAllByLabelText(copy.item.status);
    await user.clear(found);
    await user.type(found, 'Spotted');
    await user.click(colors.getByRole('button', { name: copy.item.removeStatus('Applied') }));
    await save();
    expect((sent().projects as { pinned: unknown[] }).pinned).toEqual([
      { label: 'Jobs', folder: 'Jobs', colors: { Spotted: 'blue' } },
    ]);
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
