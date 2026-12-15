// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { stubIntersectionObserver } from '@/testing/intersection-observer';
import { SettingsForm } from './SettingsForm';
import type { PluginListing } from './settings-data';

vi.mock('next/navigation', async () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: (await import('@/testing/search-params')).useSearchParams,
}));
const fetchMock = vi.fn<typeof fetch>();
const copy = fr.settings.plugins;
const HASH = 'b'.repeat(64);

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

const jobs: PluginListing = {
  id: 'jobs',
  name: 'Job search',
  version: '1.0.0',
  hash: HASH,
  status: { state: 'inactive' },
  declared: [{ key: 'greeting', label: { en: 'Greeting', fr: 'Salutation' } }],
  writesNotes: false,
};

function renderForm(config: Record<string, unknown>, plugins: PluginListing[]) {
  window.history.replaceState(null, '', '/settings?tab=plugins');
  const user = userEvent.setup();
  render(
    <SettingsForm
      config={{ vaultDir: './vault', ...config }}
      version="v1"
      lockedKeys={[]}
      restartNeeded={false}
      plugins={plugins}
      pluginsDir="/data/plugins"
      configPath="/config.json"
    />,
  );
  const card = (name: string) => within(screen.getByRole('region', { name }));
  const save = () => user.click(screen.getByRole('button', { name: fr.editor.save }));
  const sent = () => JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).config as Record<string, unknown>;
  return { user, card, save, sent };
}

describe('the plugins section', () => {
  it('says where plugins go when none is installed', () => {
    renderForm({}, []);
    expect(screen.getByText(copy.none('/data/plugins'))).toBeTruthy();
  });

  it('activates a plugin with the hash of the files shown, its tab, its folder and its own settings', async () => {
    const { user, card, save, sent } = renderForm({}, [jobs]);
    await user.click(card('Job search').getByRole('button', { name: copy.activate }));
    await user.clear(card('Job search').getByLabelText(copy.tabLabel.label));
    await user.type(card('Job search').getByLabelText(copy.tabLabel.label), 'Candidatures');
    await user.type(card('Job search').getByLabelText(copy.folder.label), 'Candidatures/Offres');
    await user.type(card('Job search').getByLabelText('Salutation'), 'Salut');
    await save();
    expect(sent().plugins).toEqual({
      jobs: { tabLabel: 'Candidatures', folder: 'Candidatures/Offres', hash: HASH, settings: { greeting: 'Salut' } },
    });
  });

  it('says before activation that a plugin may rewrite and create notes, and only of one that may', () => {
    renderForm({}, [jobs, { ...jobs, id: 'week', name: 'Week', writesNotes: true }]);
    const card = (name: string) => within(screen.getByRole('region', { name }));
    expect(card('Week').getByText(copy.writesNotes)).toBeTruthy();
    expect(card('Week').getByRole('button', { name: copy.activate })).toBeTruthy();
    expect(card('Job search').queryByText(copy.writesNotes)).toBeNull();
  });

  it('says it again when the files to accept are those of a plugin that now writes notes', () => {
    const activated = { jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: 'a'.repeat(64) } };
    const listed: PluginListing = { ...jobs, status: { state: 'refused', reason: 'changed' }, writesNotes: true };
    const { card } = renderForm({ plugins: activated }, [listed]);
    expect(card('Job search').getByText(copy.writesNotes)).toBeTruthy();
    expect(card('Job search').getByRole('button', { name: copy.acceptFiles })).toBeTruthy();
  });

  it('deactivates a plugin by dropping its key', async () => {
    const activated = { jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: HASH } };
    const { user, card, save, sent } = renderForm({ plugins: activated }, [{ ...jobs, status: { state: 'active' } }]);
    await user.click(card('Job search').getByRole('button', { name: copy.deactivate }));
    await save();
    expect(sent().plugins).toEqual({});
  });

  it('accepts the files of a plugin that changed since it was activated, recording their hash', async () => {
    const activated = { jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: 'a'.repeat(64) } };
    const listed: PluginListing = { ...jobs, status: { state: 'refused', reason: 'changed' } };
    const { user, card, save, sent } = renderForm({ plugins: activated }, [listed]);
    expect(card('Job search').getByText(copy.reasons.changed)).toBeTruthy();
    expect(card('Job search').getByText(copy.states.refused), 'not served while its files differ').toBeTruthy();
    await user.click(card('Job search').getByRole('button', { name: copy.acceptFiles }));
    expect(card('Job search').getByText(copy.states.active)).toBeTruthy();
    await save();
    expect(sent().plugins).toEqual({ jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: HASH } });
  });

  it('deactivates a refused plugin the config still activates, which would otherwise keep its tab', async () => {
    const activated = { jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: HASH } };
    const listed: PluginListing = { ...jobs, status: { state: 'refused', reason: 'unknown-api-version' } };
    const { user, card, save, sent } = renderForm({ plugins: activated }, [listed]);
    expect(card('Job search').getByText(copy.reasons['unknown-api-version'])).toBeTruthy();
    await user.click(card('Job search').getByRole('button', { name: copy.deactivate }));
    await save();
    expect(sent().plugins).toEqual({});
  });

  it('shows a plugin whose folder is gone, with the issues of its config, and deactivates it', async () => {
    const activated = { gone: { tabLabel: ' ', folder: 'Jobs', hash: HASH } };
    const listed: PluginListing = {
      id: 'gone',
      name: null,
      version: null,
      hash: null,
      status: { state: 'refused', reason: 'missing' },
      declared: [],
      writesNotes: false,
    };
    const { user, card, save, sent } = renderForm({ plugins: activated }, [listed]);
    expect(card('gone').getByText(copy.reasons.missing)).toBeTruthy();
    const refused = { issues: [{ path: ['plugins', 'gone', 'tabLabel'], message: 'Too small: expected a label' }] };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'invalid', ...refused }), {
        status: 422,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await user.click(screen.getByRole('tab', { name: fr.settings.pages.general }));
    await user.type(screen.getByLabelText(fr.settings.fields.owner.label), 'Rémy');
    await save();
    expect(await card('gone').findByText('Too small: expected a label')).toBeTruthy();
    await user.click(card('gone').getByRole('button', { name: copy.deactivate }));
    await save();
    expect(sent().plugins).toEqual({});
  });

  it('lists at the save button an issue under a plugin no card shows', async () => {
    const { user, save } = renderForm({ plugins: { 'Not An Id': {} } }, []);
    const refused = { issues: [{ path: ['plugins', 'Not An Id'], message: 'Invalid key in record' }] };
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'invalid', ...refused }), {
        status: 422,
        headers: { 'content-type': 'application/json' },
      }),
    );
    await user.click(screen.getByRole('tab', { name: fr.settings.pages.general }));
    await user.type(screen.getByLabelText(fr.settings.fields.owner.label), 'Rémy');
    await save();
    expect(await screen.findByText('plugins.Not An Id')).toBeTruthy();
    expect(screen.getByText('Invalid key in record')).toBeTruthy();
  });

  it('shows why a plugin cannot run, with nothing to activate', () => {
    const { card } = renderForm({}, [{ ...jobs, status: { state: 'refused', reason: 'unknown-api-version' } }]);
    expect(card('Job search').getByText(copy.reasons['unknown-api-version'])).toBeTruthy();
    expect(card('Job search').queryByRole('button')).toBeNull();
  });
});
