import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IndexStartError, type OpenVaultOutcome } from '@/features/vault-setup/open-vault';

// What opening the folder does is the feature's: here, only how each outcome is answered.
let outcome: () => Promise<OpenVaultOutcome>;
vi.mock('@/features/vault-setup/open-vault', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/features/vault-setup/open-vault')>()),
  openVault: () => outcome(),
}));
const { POST } = await import('./route');

const send = (body: unknown) =>
  POST(
    new Request('http://localhost/api/vault', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );

const answered = async (response: Response) => ({ status: response.status, body: await response.json() });

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('opening the vault from the dialog (ADR 0022)', () => {
  it('refuses a body that is not a folder and a version', async () => {
    expect((await send({ vaultDir: '/notes' })).status).toBe(400);
  });

  it('says the vault is noted only when it failed after the config named it', async () => {
    outcome = () => Promise.reject(new IndexStartError(new Error('EACCES: permission denied, scandir')));
    expect(await answered(await send({ vaultDir: '/notes', version: null }))).toEqual({
      status: 500,
      body: { problem: 'index-failed', error: 'EACCES: permission denied, scandir' },
    });
  });

  it('says nothing was noted when it failed before writing', async () => {
    outcome = () => Promise.reject(Object.assign(new Error('EACCES: permission denied, stat'), { code: 'EACCES' }));
    expect(await answered(await send({ vaultDir: '/root/vault', version: null }))).toEqual({
      status: 500,
      body: { problem: 'failed', error: 'EACCES: permission denied, stat' },
    });
  });

  it('asks to read the config again when it was deleted while the dialog was shown', async () => {
    outcome = () => Promise.reject(Object.assign(new Error('ENOENT: no such file'), { code: 'ENOENT' }));
    expect(await answered(await send({ vaultDir: '/notes', version: 'a'.repeat(64) }))).toEqual({
      status: 409,
      body: { problem: 'config-changed' },
    });
  });
});
