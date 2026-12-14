// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { SettingsForm } from './SettingsForm';
import type { PluginListing } from './settings-data';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();
const copy = fr.settings.plugins;
const HASH = 'b'.repeat(64);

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

const jobs: PluginListing = {
  id: 'jobs',
  name: 'Job search',
  version: '1.0.0',
  hash: HASH,
  status: { state: 'inactive' },
  declared: [{ key: 'greeting', label: { en: 'Greeting', fr: 'Salutation' } }],
};

function renderForm(config: Record<string, unknown>, plugins: PluginListing[]) {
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
    await user.click(card('Job search').getByRole('button', { name: copy.acceptFiles }));
    await save();
    expect(sent().plugins).toEqual({ jobs: { tabLabel: 'Jobs', folder: 'Jobs', hash: HASH } });
  });

  it('shows why a plugin cannot run, with nothing to activate', () => {
    const { card } = renderForm({}, [{ ...jobs, status: { state: 'refused', reason: 'unknown-api-version' } }]);
    expect(card('Job search').getByText(copy.reasons['unknown-api-version'])).toBeTruthy();
    expect(card('Job search').queryByRole('button')).toBeNull();
  });
});
