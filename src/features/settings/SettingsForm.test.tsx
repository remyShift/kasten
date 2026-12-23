// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOCKED_CONFIG_KEYS } from '@/settings/config-writer';
import { fr } from '@/shared/i18n/fr';
import { stubIntersectionObserver } from '@/testing/intersection-observer';
import { SettingsForm } from './SettingsForm';

const refresh = vi.fn();
vi.mock('next/navigation', async () => ({
  useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: (await import('@/testing/search-params')).useSearchParams,
}));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  stubIntersectionObserver();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
});

const copy = fr.settings;
const label = (key: keyof typeof copy.fields) => copy.fields[key].label;
const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const written = {
  vaultDir: './vault',
  owner: 'Rémy',
  projects: { tasksFolder: 'Tâches' },
  semanticSearch: { command: 'rag', args: ['--vault'], tool: 'search' },
};

function renderForm(props: Partial<Parameters<typeof SettingsForm>[0]> = {}, search = '') {
  window.history.replaceState(null, '', `/settings${search}`);
  const user = userEvent.setup();
  render(
    <SettingsForm
      config={written}
      version="v1"
      lockedKeys={[...LOCKED_CONFIG_KEYS]}
      restartNeeded={false}
      plugins={[]}
      pluginsDir="/data/plugins"
      deducedDateFormat={null}
      configPath="/home/me/.config/kasten/config.json"
      {...props}
    />,
  );
  const save = () => user.click(screen.getByRole('button', { name: fr.editor.save }));
  const sent = () => JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)) as { config: Record<string, unknown> };
  const openTab = (name: keyof typeof copy.pages) => user.click(screen.getByRole('tab', { name: copy.pages[name] }));
  return { user, save, sent, openTab };
}

describe('SettingsForm', () => {
  it('saves an edit with the version it was read at, keeping the keys and their order', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save, sent } = renderForm();
    expect(screen.getByLabelText(label('owner'))).toHaveProperty('value', 'Rémy');
    await user.clear(screen.getByLabelText(label('owner')));
    await user.type(screen.getByLabelText(label('owner')), 'Remy');
    await save();
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/settings');
    expect(init?.method).toBe('PUT');
    expect(JSON.parse(String(init?.body))).toEqual({ config: { ...written, owner: 'Remy' }, version: 'v1' });
    expect(Object.keys(sent().config)).toEqual(['vaultDir', 'owner', 'projects', 'semanticSearch']);
    expect(await screen.findByText(copy.saved)).toBeTruthy();
    expect(refresh).toHaveBeenCalled();
  });

  describe('the date format of the vault (ADR 0048)', () => {
    const deducedDateFormat = { format: 'DD-MM-YYYY', found: true };

    it('shows the one read in the notes, written only once the user types one', async () => {
      fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
      const { user, save, sent } = renderForm({ deducedDateFormat });
      const field = screen.getByLabelText(label('dateFormat'));
      expect(field).toHaveProperty('value', '');
      expect(screen.getByText(copy.dateFormatNotes.found('DD-MM-YYYY', '24-12-2026'))).toBeTruthy();
      await user.type(screen.getByLabelText(label('owner')), '!');
      await user.type(field, 'D/M/YYYY');
      expect(screen.getByText(copy.dateFormatNotes.chosen('24/12/2026'))).toBeTruthy();
      await save();
      expect(sent().config).toEqual({ ...written, owner: 'Rémy!', dateFormat: 'D/M/YYYY' });
    });

    it('says when it is only a default, no note holding a date', () => {
      renderForm({ deducedDateFormat: { format: 'YYYY-MM-DD', found: false } });
      expect(screen.getByText(copy.dateFormatNotes.none('YYYY-MM-DD', '2026-12-24'))).toBeTruthy();
    });

    it('shows no example of a format that writes no day, and the reason it is refused', async () => {
      const issues = [{ path: ['dateFormat'], message: 'dateFormat must write a whole day' }];
      fetchMock.mockResolvedValueOnce(answer(422, { issues }));
      const { user, save } = renderForm({ deducedDateFormat });
      await user.type(screen.getByLabelText(label('dateFormat')), 'MM-YYYY');
      expect(screen.queryByText(/^(Le 24 décembre|Lu dans tes fiches)/)).toBeNull();
      await save();
      expect(await screen.findByText('dateFormat must write a whole day')).toBeTruthy();
    });
  });

  it('saves from the new version once saved, and only once something changed', async () => {
    fetchMock.mockResolvedValue(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save } = renderForm();
    expect(screen.getByRole('button', { name: fr.editor.save })).toHaveProperty('disabled', true);
    await user.type(screen.getByLabelText(label('locale')), 'fr');
    await save();
    await user.type(screen.getByLabelText(label('locale')), '-FR');
    await save();
    expect(JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body)).version).toBe('v2');
  });

  it('keeps what was typed while a save was on its way, still to be saved', async () => {
    let answerSave: (response: Response) => void = () => {};
    fetchMock
      .mockReturnValueOnce(new Promise((resolve) => (answerSave = resolve)))
      .mockResolvedValueOnce(answer(200, { version: 'v3', restartNeeded: false }));
    const { user, save, sent, openTab } = renderForm();
    await user.type(screen.getByLabelText(label('locale')), 'fr');
    await save();
    await openTab('advanced');
    await user.type(screen.getByLabelText(label('exclude')), 'Archive/**');
    answerSave(answer(200, { version: 'v2', restartNeeded: false }));
    expect(await screen.findByText(copy.saved)).toBeTruthy();
    expect(screen.getByLabelText(label('exclude'))).toHaveProperty('value', 'Archive/**');
    await save();
    expect(sent().config).toMatchObject({ locale: 'fr', exclude: ['Archive/**'] });
    expect(JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).version).toBe('v2');
  });

  it('removes a field emptied from the file, so its default applies again', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save, sent } = renderForm();
    await user.clear(screen.getByLabelText(label('projects.tasksFolder')));
    await save();
    expect(sent().config.projects).toEqual({});
  });

  it('shows tasks kept at the root of their project as "/", and leaves the file as it is', () => {
    renderForm({ config: { ...written, projects: { tasksFolder: '' } } });
    expect(screen.getByLabelText(label('projects.tasksFolder'))).toHaveProperty('value', '/');
    expect(screen.getByRole('button', { name: fr.editor.save })).toHaveProperty('disabled', true);
  });

  it('reads a list one item per line', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save, sent } = renderForm({}, '?tab=advanced');
    await user.type(screen.getByLabelText(label('exclude')), 'Archive/**{Enter}{Enter} Old/** ');
    await save();
    expect(sent().config.exclude).toEqual(['Archive/**', 'Old/**']);
  });

  it('picks one template for every task, or the general one completed by each project, merged by default (ADR 0022)', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save, sent } = renderForm();
    const mode = screen.getByLabelText(label('projects.templateMode'));
    expect(mode).toHaveProperty('value', 'merged');
    await user.selectOptions(mode, copy.templateModes.single);
    await save();
    expect(sent().config.projects).toEqual({ tasksFolder: 'Tâches', templateMode: 'single' });
  });

  it('gives a mode chosen for the archivist the block it needs', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save, sent } = renderForm();
    await user.selectOptions(screen.getByLabelText(label('archivist.defaultMode')), copy.modes.claude);
    await save();
    expect(sent().config.archivist).toEqual({ defaultMode: 'claude', claude: {} });
  });

  it('writes no block a field or a mode left empty, since a model block turns that mode on', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: false }));
    const { user, save, sent } = renderForm();
    await user.type(screen.getByLabelText(label('archivist.claude.model')), 'o');
    await user.clear(screen.getByLabelText(label('archivist.claude.model')));
    await user.selectOptions(screen.getByLabelText(label('archivist.defaultMode')), copy.modes.local);
    await user.selectOptions(screen.getByLabelText(label('archivist.defaultMode')), copy.modes.search);
    await user.type(screen.getByLabelText(label('owner')), '!');
    await save();
    expect(sent().config.archivist).toEqual({ defaultMode: 'search' });
  });

  it('holds the save while the local model options are not a JSON object', async () => {
    const { user } = renderForm({}, '?tab=advanced');
    await user.click(screen.getByLabelText(label('archivist.local.options')));
    await user.paste('{ nope');
    expect(screen.getByText(copy.notJson)).toBeTruthy();
    expect(screen.getByRole('button', { name: fr.editor.save })).toHaveProperty('disabled', true);
  });

  it('lets a reload from the disk drop a JSON left unfinished', async () => {
    fetchMock
      .mockResolvedValueOnce(answer(409, {}))
      .mockResolvedValueOnce(answer(200, { config: written, version: 'v9', restartNeeded: false }));
    const { user, save, openTab } = renderForm();
    await user.type(screen.getByLabelText(label('locale')), 'fr');
    await save();
    await openTab('advanced');
    await user.click(screen.getByLabelText(label('archivist.local.options')));
    await user.paste('{ nope');
    await user.click(screen.getByRole('button', { name: fr.editor.reload }));
    await screen.findByDisplayValue('Rémy');
    await openTab('general');
    await user.type(screen.getByLabelText(label('owner')), '!');
    expect(screen.getByRole('button', { name: fr.editor.save })).toHaveProperty('disabled', false);
  });

  it('explains a field between its label and the control, which it describes', () => {
    renderForm();
    const control = screen.getByLabelText(label('owner'));
    const hint = screen.getByText(copy.fields.owner.hint);
    expect(control.getAttribute('aria-describedby')).toBe(hint.id);
    expect(hint.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(
      screen.getByText(label('owner')).compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it('shows the keys that run something, with no way to change them here', () => {
    renderForm();
    expect(screen.getByText(copy.lockedHint('/home/me/.config/kasten/config.json'))).toBeTruthy();
    expect(screen.getByText('"rag"')).toBeTruthy();
    expect(screen.queryByDisplayValue('rag')).toBeNull();
  });

  it('shows the search tool and its arguments read-only, since they pick what runs on each question', () => {
    renderForm();
    expect(screen.getByText('semanticSearch.tool')).toBeTruthy();
    expect(screen.getByText('"search"')).toBeTruthy();
    expect(screen.queryByDisplayValue('search')).toBeNull();
    expect(screen.getByText('semanticSearch.queryArgument')).toBeTruthy();
    expect(screen.getByText('semanticSearch.limitArgument')).toBeTruthy();
  });

  it('says a restart is due, from the page or after a save', async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { version: 'v2', restartNeeded: true }));
    const { user, save } = renderForm({}, '?tab=advanced');
    expect(screen.queryByText(copy.restartNeeded)).toBeNull();
    await user.clear(screen.getByLabelText(label('vaultDir')));
    await user.type(screen.getByLabelText(label('vaultDir')), '../other');
    await save();
    expect(await screen.findByText(copy.restartNeeded)).toBeTruthy();
    expect(screen.getByText(copy.savedForRestart)).toBeTruthy();
    expect(screen.queryByText(copy.saved)).toBeNull();
  });

  it('says the file changed on disk, keeps the edits, and reloads what the disk holds on demand', async () => {
    const onDisk = { vaultDir: './vault', locale: 'en', exclude: ['Old/**'] };
    fetchMock
      .mockResolvedValueOnce(answer(409, { config: onDisk, version: 'v9' }))
      .mockResolvedValueOnce(answer(200, { config: onDisk, version: 'v9', restartNeeded: false }))
      .mockResolvedValueOnce(answer(200, { version: 'v10', restartNeeded: false }));
    const { user, save } = renderForm();
    await user.type(screen.getByLabelText(label('locale')), 'fr');
    await save();
    expect((await screen.findByRole('alert')).textContent).toContain(copy.conflict);
    expect(screen.getByLabelText(label('locale'))).toHaveProperty('value', 'fr');
    await user.click(screen.getByRole('button', { name: fr.editor.reload }));
    expect(await screen.findByDisplayValue('en')).toBe(screen.getByLabelText(label('locale')));
    expect(screen.getByLabelText(label('exclude'))).toHaveProperty('value', 'Old/**');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.type(screen.getByLabelText(label('owner')), 'Me');
    await save();
    expect(JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)).version).toBe('v9');
  });

  it('shows a refusal at a key the page has no field for, with its key', async () => {
    fetchMock.mockResolvedValueOnce(answer(422, { issues: [{ path: ['futureKey'], message: 'Unknown here' }] }));
    const { user, save } = renderForm();
    await user.type(screen.getByLabelText(label('owner')), '!');
    await save();
    expect(await screen.findByText('futureKey')).toBeTruthy();
    expect(screen.getByText('Unknown here')).toBeTruthy();
  });

  it('flags each field the config refused, and the key only the file may change', async () => {
    fetchMock
      .mockResolvedValueOnce(answer(422, { issues: [{ path: ['projects', 'tasksFolder'], message: 'Hidden folder' }] }))
      .mockResolvedValueOnce(answer(403, { key: 'semanticSearch.command' }));
    const { user, save } = renderForm();
    await user.type(screen.getByLabelText(label('projects.tasksFolder')), '/.hidden');
    await save();
    expect(await screen.findByText('Hidden folder')).toBeTruthy();
    expect(screen.getByText(copy.invalid)).toBeTruthy();
    await save();
    expect(await screen.findByText(copy.locked('semanticSearch.command'))).toBeTruthy();
  });
});
