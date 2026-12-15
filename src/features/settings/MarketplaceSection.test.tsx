// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MarketplacePlugin } from '@/plugins/marketplace';
import { fr } from '@/shared/i18n/fr';
import { MarketplaceSection } from './MarketplaceSection';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh, push: vi.fn(), prefetch: vi.fn() }) }));
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  refresh.mockReset();
});

const copy = fr.settings.marketplace;
const answer = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const plugin = (id: string, state: MarketplacePlugin['state'], installedVersion: string | null = null) => ({
  entry: {
    id,
    name: `Plugin ${id}`,
    author: 'Someone',
    description: `What ${id} does.`,
    repository: `https://github.com/someone/${id}`,
    version: '2.0.0',
    archive: `https://github.com/someone/${id}/releases/download/v2.0.0/${id}.tar.gz`,
    apiVersion: 1,
    hash: 'a'.repeat(64),
  },
  state,
  installedVersion,
});

const listed = (...plugins: MarketplacePlugin[]) => ({
  state: 'listed',
  registry: 'https://registry/plugins.json',
  plugins,
});

async function opened(listing: unknown) {
  const user = userEvent.setup();
  fetchMock.mockResolvedValueOnce(answer(200, listing));
  render(<MarketplaceSection />);
  expect(fetchMock).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: copy.open }));
  return user;
}

const card = (name: string) => screen.getByRole('region', { name });

describe('MarketplaceSection', () => {
  it('asks for the registry only once the user opens it, then lists each plugin with what can be done to it', async () => {
    await opened(
      listed(
        plugin('fresh', 'available'),
        plugin('current', 'installed', '2.0.0'),
        plugin('older', 'update', '1.0.0'),
        plugin('mine', 'by-hand'),
        plugin('gone', 'withdrawn', '1.0.0'),
        plugin('future', 'needs-newer-kasten'),
        plugin('stuck', 'needs-newer-kasten', '1.0.0'),
      ),
    );
    expect(fetchMock).toHaveBeenCalledWith('/api/marketplace');
    const button = (name: string, label: string) => within(card(name)).queryByRole('button', { name: label });
    expect(button('Plugin fresh', copy.install)).not.toBeNull();
    expect(button('Plugin current', copy.remove)).not.toBeNull();
    expect(button('Plugin current', copy.install)).toBeNull();
    expect(button('Plugin older', copy.update)).not.toBeNull();
    expect(card('Plugin older').textContent).toContain(copy.updateFrom('1.0.0', '2.0.0'));
    expect(within(card('Plugin mine')).queryAllByRole('button')).toEqual([]);
    expect(card('Plugin mine').textContent).toContain(copy.byHand);
    expect(button('Plugin gone', copy.remove)).not.toBeNull();
    expect(within(card('Plugin future')).queryAllByRole('button')).toEqual([]);
    expect(card('Plugin future').textContent).toContain(copy.needsNewerKasten('2.0.0', null));
    expect(
      within(card('Plugin stuck'))
        .getAllByRole('button')
        .map((it) => it.textContent),
    ).toEqual([copy.remove]);
    expect(within(card('Plugin fresh')).getByRole('link', { name: copy.source })).toHaveProperty(
      'href',
      'https://github.com/someone/fresh',
    );
  });

  it('installs by id alone, then lists again and refreshes the page so the plugin shows above', async () => {
    const user = await opened(listed(plugin('fresh', 'available')));
    fetchMock.mockResolvedValueOnce(answer(200, { ok: true }));
    fetchMock.mockResolvedValueOnce(answer(200, listed(plugin('fresh', 'installed', '2.0.0'))));
    await user.click(screen.getByRole('button', { name: copy.install }));
    expect(fetchMock.mock.calls[1]).toEqual(['/api/marketplace/fresh', { method: 'PUT' }]);
    expect(await screen.findByRole('button', { name: copy.remove })).toBeDefined();
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('says why an install was refused, on the plugin it concerns', async () => {
    const user = await opened(listed(plugin('fresh', 'available')));
    fetchMock.mockResolvedValueOnce(answer(422, { reason: 'hash-mismatch' }));
    fetchMock.mockResolvedValueOnce(answer(200, listed(plugin('fresh', 'available'))));
    await user.click(screen.getByRole('button', { name: copy.install }));
    expect((await within(card('Plugin fresh')).findByRole('alert')).textContent).toContain(
      copy.refusals['hash-mismatch'],
    );
  });

  it('removes with DELETE, and says when the plugin is still active', async () => {
    const user = await opened(listed(plugin('current', 'installed', '2.0.0')));
    fetchMock.mockResolvedValueOnce(answer(409, { reason: 'active' }));
    fetchMock.mockResolvedValueOnce(answer(200, listed(plugin('current', 'installed', '2.0.0'))));
    await user.click(screen.getByRole('button', { name: copy.remove }));
    expect(fetchMock.mock.calls[1]).toEqual(['/api/marketplace/current', { method: 'DELETE' }]);
    expect((await screen.findByRole('alert')).textContent).toContain(copy.refusals.active);
  });

  it('says something jammed when an answer gives no reason, rather than blaming the download', async () => {
    const user = await opened(listed(plugin('current', 'installed', '2.0.0')));
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    fetchMock.mockResolvedValueOnce(answer(200, listed(plugin('current', 'installed', '2.0.0'))));
    await user.click(screen.getByRole('button', { name: copy.remove }));
    expect((await screen.findByRole('alert')).textContent).toContain(copy.refusals.failed);
  });

  it('says when the registry is out of reach, naming it', async () => {
    await opened({ state: 'unreachable', registry: 'https://registry/plugins.json' });
    expect(await screen.findByText(copy.unreachable('https://registry/plugins.json'))).toBeDefined();
  });
});
