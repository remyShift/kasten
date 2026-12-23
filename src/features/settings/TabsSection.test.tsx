// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { stubIntersectionObserver } from '@/testing/intersection-observer';
import { SettingsForm } from './SettingsForm';

vi.mock('next/navigation', async () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: (await import('@/testing/search-params')).useSearchParams,
}));
const fetchMock = vi.fn<typeof fetch>();
const copy = fr.settings.tabs;
const HASH = 'b'.repeat(64);
const named = (label: string) => copy.move(label);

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

const PINNED_AND_PLUGIN = {
  projects: { pinned: [{ label: 'Lectures', folder: 'Reading/' }] },
  plugins: { jobs: { tabLabel: 'Candidatures', folder: 'Jobs', hash: HASH } },
};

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
  const list = () => within(screen.getByRole('list', { name: copy.label }));
  const rows = () => list().getAllByRole('listitem');
  // Each row's handle is named after its tab.
  const labels = () =>
    list()
      .getAllByRole('button')
      .map((handle) => handle.getAttribute('aria-label'));
  const save = () => user.click(screen.getByRole('button', { name: fr.editor.save }));
  const sent = () => JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).config as Record<string, unknown>;
  return { user, list, rows, labels, save, sent };
}

describe('the header tabs section (ADR 0032)', () => {
  it('lists every tab in the header’s order: the sections, the pinned folders, the active plugins', () => {
    const { labels } = renderForm(PINNED_AND_PLUGIN);
    expect(labels()).toEqual(
      [
        'Le bureau',
        'Le tiroir',
        'Le liège',
        'Les projets',
        "L'archiviste",
        'Les registres',
        'Lectures',
        'Candidatures',
      ].map(named),
    );
  });

  it('follows the saved order, a tab it does not name at the end, an id of a tab gone skipped', () => {
    const { labels } = renderForm({
      ...PINNED_AND_PLUGIN,
      tabs: {
        order: ['plugin:jobs', 'plugin:gone', 'registers', 'desk', 'drawer', 'corkboard', 'projects', 'archivist'],
      },
    });
    expect(labels()).toEqual(
      [
        'Candidatures',
        'Les registres',
        'Le bureau',
        'Le tiroir',
        'Le liège',
        'Les projets',
        "L'archiviste",
        'Lectures',
      ].map(named),
    );
  });

  it('moves a tab with the arrows of its handle and saves the whole order, keeping the focus on the handle', async () => {
    const { user, labels, save, sent } = renderForm(PINNED_AND_PLUGIN);
    screen.getByRole('button', { name: copy.move('Candidatures') }).focus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(labels().slice(5)).toEqual(['Candidatures', 'Les registres', 'Lectures'].map(named));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: copy.move('Candidatures') }));
    expect(screen.getByRole('status').textContent).toBe(copy.moved('Candidatures', 6));
    await save();
    expect(sent().tabs).toEqual({
      order: ['desk', 'drawer', 'corkboard', 'projects', 'archivist', 'plugin:jobs', 'registers', 'pinned:Reading'],
      hidden: [],
    });
  });

  it('moves a tab dragged by its handle onto another row', () => {
    const { rows, labels } = renderForm({});
    fireEvent.pointerDown(screen.getByRole('button', { name: copy.move('Les registres') }));
    expect(rows()[5]?.getAttribute('draggable')).toBe('true');
    fireEvent.dragStart(rows()[5]!);
    fireEvent.dragOver(rows()[0]!);
    fireEvent.drop(rows()[0]!);
    expect(labels()[0]).toBe(named('Les registres'));
  });

  it('hides a tab and shows it again, keeping its place and the keys a later version wrote', async () => {
    const { user, save, sent } = renderForm({ ...PINNED_AND_PLUGIN, tabs: { later: true } });
    const shown = screen.getByRole('checkbox', { name: copy.show('Lectures') });
    expect((shown as HTMLInputElement).checked).toBe(true);
    await user.click(shown);
    await user.click(screen.getByRole('checkbox', { name: copy.show('Le bureau') }));
    await save();
    expect(sent().tabs).toMatchObject({ later: true, hidden: ['desk', 'pinned:Reading'] });
    await user.click(screen.getByRole('checkbox', { name: copy.show('Le bureau') }));
    await save();
    expect((sent().tabs as { hidden: string[] }).hidden).toEqual(['pinned:Reading']);
  });

  it('writes nothing under tabs while the list is left alone', async () => {
    const { user, save, sent } = renderForm(PINNED_AND_PLUGIN);
    await user.clear(screen.getByLabelText(fr.settings.fields.owner.label));
    await user.type(screen.getByLabelText(fr.settings.fields.owner.label), 'Camille');
    await save();
    expect(sent()).not.toHaveProperty('tabs');
  });

  it('lists a folder pinned on the sheet before it is saved, at the end', async () => {
    const { user, labels } = renderForm({});
    await user.click(screen.getByRole('button', { name: fr.settings.lists['projects.pinned'].add }));
    const pinned = within(screen.getByRole('list', { name: fr.settings.lists['projects.pinned'].label }));
    await user.type(pinned.getByLabelText(fr.settings.item.label), 'Écriture');
    await user.type(pinned.getByLabelText(fr.settings.item.folder), 'Writing');
    expect(labels().at(-1)).toBe(named('Écriture'));
  });
});
