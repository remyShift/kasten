// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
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
const copy = fr.settings;

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  stubIntersectionObserver();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

function renderForm(props: Partial<Parameters<typeof SettingsForm>[0]> = {}, search = '') {
  window.history.replaceState(null, '', `/settings${search}`);
  const user = userEvent.setup();
  render(
    <SettingsForm
      config={{ vaultDir: './vault' }}
      version="v1"
      lockedKeys={[]}
      restartNeeded={false}
      plugins={[]}
      pluginsDir="/data/plugins"
      deducedDateFormat={null}
      configPath="/config.json"
      {...props}
    />,
  );
  const tab = (name: string) => screen.getByRole('tab', { name });
  const panel = () => screen.getByRole('tabpanel');
  const refuse = (...paths: string[][]) =>
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ issues: paths.map((path) => ({ path, message: 'Refused' })) }), { status: 422 }),
    );
  const editAndSave = async () => {
    await user.type(screen.getByLabelText(copy.fields.owner.label), '!');
    await user.click(screen.getByRole('button', { name: fr.editor.save }));
  };
  return { user, tab, panel, refuse, editAndSave };
}

const sectionOf = (name: string) => screen.getByText(name).closest('details')!;

describe('the settings tabs', () => {
  it('opens on General, its first section unfolded and the others folded', () => {
    const { tab, panel } = renderForm();
    expect(tab(copy.pages.general).getAttribute('aria-selected')).toBe('true');
    expect(within(panel()).getByText(copy.sections.projects)).toBeTruthy();
    expect(sectionOf(copy.sections.projects).open).toBe(true);
    for (const name of ['archivist', 'vault', 'cabinet', 'tabs'] as const)
      expect(sectionOf(copy.sections[name]).open, name).toBe(false);
  });

  it('shows one tab at a time and keeps it in the address, so a reload comes back to it', async () => {
    const { user, tab, panel } = renderForm();
    await user.click(tab(copy.pages.plugins));
    expect(within(panel()).getByText(copy.plugins.trust)).toBeTruthy();
    expect(within(panel()).queryByText(copy.sections.projects)).toBeNull();
    expect(window.location.search).toBe('?tab=plugins');
    await user.click(tab(copy.pages.general));
    expect(window.location.search).toBe('');
  });

  it('opens on the tab the address names', () => {
    const { tab } = renderForm({}, '?tab=advanced');
    expect(tab(copy.pages.advanced).getAttribute('aria-selected')).toBe('true');
  });

  it('follows an address that changes under it, as a click on the header’s settings button does', async () => {
    const { user, tab } = renderForm();
    await user.click(tab(copy.pages.advanced));
    act(() => window.history.replaceState(null, '', '/settings'));
    expect(tab(copy.pages.general).getAttribute('aria-selected')).toBe('true');
  });

  it('moves from tab to tab with the arrows, around the ends', async () => {
    const { user, tab } = renderForm();
    tab(copy.pages.general).focus();
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(tab(copy.pages.advanced));
    expect(tab(copy.pages.advanced).getAttribute('aria-selected')).toBe('true');
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(tab(copy.pages.general));
  });

  it('keeps what was typed in a tab while another one shows', async () => {
    const { user, tab } = renderForm({}, '?tab=advanced');
    const options = () => screen.getByLabelText(copy.fields['archivist.local.options'].label);
    await user.click(options());
    await user.paste('{ nope');
    await user.click(tab(copy.pages.general));
    await user.click(tab(copy.pages.advanced));
    expect(options()).toHaveProperty('value', '{ nope');
  });

  it('says at the save button, from another tab, that unfinished JSON holds the save', async () => {
    const { user, tab } = renderForm({}, '?tab=advanced');
    await user.click(screen.getByLabelText(copy.fields['archivist.local.options'].label));
    await user.paste('{ nope');
    expect(screen.queryByText('archivist.local.options'), 'its field says so already').toBeNull();
    await user.click(tab(copy.pages.general));
    const line = screen.getByText('archivist.local.options').closest('li')!;
    expect(line.textContent).toContain(copy.notJson);
  });

  it('brings a refused save to the tab that shows the refusal', async () => {
    const { tab, refuse, editAndSave } = renderForm();
    refuse(['projects', 'timeline', 'start']);
    await editAndSave();
    expect(await screen.findByText('Refused')).toBeTruthy();
    expect(tab(copy.pages.advanced).getAttribute('aria-selected')).toBe('true');
  });

  it('unfolds the section that shows the refusal, and lists at the save button the ones in another tab', async () => {
    const { tab, refuse, editAndSave } = renderForm();
    refuse(['captureFolder'], ['exclude']);
    await editAndSave();
    expect(await screen.findByText('exclude')).toBeTruthy();
    expect(screen.queryByText('captureFolder')).toBeNull();
    expect(sectionOf(copy.sections.vault).open).toBe(true);
    expect(tab(copy.pages.general).getAttribute('aria-selected')).toBe('true');
  });

  it('lists at the save button a refusal whose section the user folded again', async () => {
    const { user, refuse, editAndSave } = renderForm();
    refuse(['captureFolder']);
    await editAndSave();
    await screen.findByText('Refused');
    expect(screen.queryByText('captureFolder')).toBeNull();
    await user.click(screen.getByText(copy.sections.vault));
    expect(await screen.findByText('captureFolder')).toBeTruthy();
  });
});
