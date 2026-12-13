// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { en } from '@/shared/i18n/en';
import { fr } from '@/shared/i18n/fr';
import { I18nProvider } from '@/shared/i18n/I18nProvider';
import type { MissingVault } from '@/settings/vault-folder';
import { VaultSetupDialog } from './VaultSetupDialog';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));

const fetchMock = vi.fn<typeof fetch>();
const showModal = vi.fn(function (this: HTMLDialogElement) {
  this.open = true;
});

beforeEach(() => {
  vi.stubGlobal('fetch', fetchMock);
  // jsdom has no modal dialogs: opening one only needs to show it, and is recorded.
  HTMLDialogElement.prototype.showModal = showModal;
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
    this.dispatchEvent(new Event('close'));
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
  showModal.mockClear();
});

const noConfig: MissingVault = {
  reason: 'no-config',
  vaultDir: null,
  version: null,
  configPath: '/home/someone/.config/kasten/config.json',
};

function show(missing: MissingVault = noConfig) {
  const user = userEvent.setup();
  render(<VaultSetupDialog {...missing} />);
  return {
    user,
    dialog: screen.getByRole('dialog', { name: fr.vaultSetup.title }),
    field: screen.getByLabelText(fr.vaultSetup.field) as HTMLInputElement,
  };
}

/** The text of the elements that describe this one, as a screen reader reads it after its name. */
const description = (element: HTMLElement) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .filter(Boolean)
    .join(' ');

const answer = (status: number, body: unknown) => fetchMock.mockResolvedValueOnce(Response.json(body, { status }));

describe('the vault dialog (ADR 0023)', () => {
  it('opens as a modal, says why and where the config goes, and describes the field with its hint', () => {
    const { dialog, field } = show();
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(description(dialog)).toBe(fr.vaultSetup.noConfig(noConfig.configPath));
    expect(description(field)).toBe(fr.vaultSetup.hint);
    expect(document.activeElement).toBe(field);
    expect(dialog.getAttribute('closedby')).toBe('none');
  });

  it('cannot be dismissed: Escape is refused, and a dialog closed anyway opens again', () => {
    const { dialog } = show();
    const cancel = new Event('cancel', { cancelable: true });
    dialog.dispatchEvent(cancel);
    expect(cancel.defaultPrevented).toBe(true);
    (dialog as HTMLDialogElement).close();
    expect(showModal).toHaveBeenCalledTimes(2);
    expect((dialog as HTMLDialogElement).open).toBe(true);
  });

  it('starts from the folder the config names, when it names one', () => {
    const { dialog, field } = show({
      reason: 'not-found',
      vaultDir: '/Volumes/Backup/vault',
      version: 'a'.repeat(64),
      configPath: noConfig.configPath,
    });
    expect(field.value).toBe('/Volumes/Backup/vault');
    expect(description(dialog)).toBe(fr.vaultSetup.notFound('/Volumes/Backup/vault'));
  });

  it('sends the folder with the version it was shown with, then reloads the page once the vault is open', async () => {
    const { user, field } = show();
    answer(200, { opened: true });
    await user.type(field, '~/Notes');
    await user.click(screen.getByRole('button', { name: fr.vaultSetup.open }));
    expect(fetchMock).toHaveBeenCalledWith('/api/vault', expect.objectContaining({ method: 'POST' }));
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).toEqual({ vaultDir: '~/Notes', version: null });
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('says why a folder was refused, on the field, and stays open', async () => {
    const { user, field, dialog } = show();
    answer(422, { problem: 'not-a-vault' });
    await user.type(field, '/home/someone');
    await user.click(screen.getByRole('button', { name: fr.vaultSetup.open }));
    expect((await screen.findByRole('alert')).textContent).toBe(fr.vaultSetup.problems.notAVault);
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(description(field)).toBe(`${fr.vaultSetup.hint} ${fr.vaultSetup.problems.notAVault}`);
    expect((dialog as HTMLDialogElement).open).toBe(true);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('reads the config again when it changed meanwhile, and shows what keeps a broken one from loading', async () => {
    const { user, field } = show();
    answer(409, { problem: 'config-changed' });
    await user.type(field, '/notes');
    await user.click(screen.getByRole('button', { name: fr.vaultSetup.open }));
    expect((await screen.findByRole('alert')).textContent).toBe(fr.vaultSetup.problems.configChanged);
    expect(refresh).toHaveBeenCalledTimes(1);

    answer(422, { problem: 'invalid-config', error: 'activity: Invalid option' });
    await user.click(screen.getByRole('button', { name: fr.vaultSetup.open }));
    expect((await screen.findByRole('alert')).textContent).toBe(
      `${fr.vaultSetup.problems.invalidConfig}activity: Invalid option`,
    );
  });

  it('says so when the app does not answer', async () => {
    const { user, field } = show();
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await user.type(field, '/notes');
    await user.click(screen.getByRole('button', { name: fr.vaultSetup.open }));
    expect((await screen.findByRole('alert')).textContent).toBe(fr.vaultSetup.problems.network);
  });

  it('speaks English to an English interface', () => {
    render(
      <I18nProvider language="en">
        <VaultSetupDialog {...noConfig} />
      </I18nProvider>,
    );
    expect(screen.getByRole('dialog', { name: en.vaultSetup.title })).toBeTruthy();
    expect(screen.getByRole('button', { name: en.vaultSetup.open })).toBeTruthy();
  });

  it('keeps the field from sending nothing, and Escape on it closes nothing', async () => {
    const { field, dialog } = show();
    expect((screen.getByRole('button', { name: fr.vaultSetup.open }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect((dialog as HTMLDialogElement).open).toBe(true);
  });
});
