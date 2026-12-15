import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localServer, type LocalServer } from '@/testing/http-server';
import { DEFAULT_REGISTRY_URL, fetchRegistryIndex, registryUrlOf } from './registry-index';

let server: LocalServer;
beforeEach(async () => {
  server = await localServer();
});
afterEach(() => server.close());

const entry = (overrides: Record<string, unknown> = {}) => ({
  id: 'jobs',
  name: 'Jobs',
  author: 'Someone',
  description: 'Offers by day of arrival.',
  repository: 'https://github.com/someone/kasten-jobs',
  version: '1.0.0',
  archive: 'https://github.com/someone/kasten-jobs/releases/download/v1.0.0/jobs.tar.gz',
  apiVersion: 1,
  hash: 'a'.repeat(64),
  ...overrides,
});

const serveIndex = (index: unknown) => server.serve('/plugins.json', { body: JSON.stringify(index) });

describe('fetchRegistryIndex', () => {
  it('gives the entries of the index', async () => {
    serveIndex({ plugins: [entry()] });
    expect(await fetchRegistryIndex(`${server.url}/plugins.json`)).toEqual({ ok: true, entries: [entry()] });
  });

  it('keeps an entry with fields a later index adds, without them', async () => {
    serveIndex({ plugins: [entry({ screenshots: ['a.png'] })], updated: '2026-12-01' });
    expect(await fetchRegistryIndex(`${server.url}/plugins.json`)).toEqual({ ok: true, entries: [entry()] });
  });

  it.each([
    ['an entry without its hash', { plugins: [entry({ hash: undefined })] }],
    ['an entry without its API version', { plugins: [entry({ apiVersion: undefined })] }],
    ['a hash that is not a sha-256', { plugins: [entry({ hash: 'abc' })] }],
    ['an id a plugin folder cannot have', { plugins: [entry({ id: '../jobs' })] }],
    ['the same id twice', { plugins: [entry(), entry({ name: 'Other' })] }],
    ['an archive over plain http to another machine', { plugins: [entry({ archive: 'http://example.com/a.tar.gz' })] }],
    ['no list of plugins', [entry()]],
  ])('refuses the whole index for %s', async (_, index) => {
    serveIndex(index);
    expect(await fetchRegistryIndex(`${server.url}/plugins.json`)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('refuses an index that is not JSON', async () => {
    server.serve('/plugins.json', { body: '<html>' });
    expect(await fetchRegistryIndex(`${server.url}/plugins.json`)).toEqual({ ok: false, reason: 'unreadable' });
  });

  it('says the registry is unreachable when it answers an error, or nothing', async () => {
    expect(await fetchRegistryIndex(`${server.url}/missing.json`)).toEqual({ ok: false, reason: 'unreachable' });
    const url = `${server.url}/plugins.json`;
    await server.close();
    expect(await fetchRegistryIndex(url)).toEqual({ ok: false, reason: 'unreachable' });
    server = await localServer();
  });

  it('fetches nothing from an address over plain http to another machine', async () => {
    expect(await fetchRegistryIndex('http://example.com/plugins.json')).toEqual({ ok: false, reason: 'unreachable' });
  });
});

describe('registryUrlOf', () => {
  it("is the config's pluginRegistry, else the owner's registry", () => {
    expect(registryUrlOf({ pluginRegistry: 'http://127.0.0.1:9/plugins.json' })).toBe(
      'http://127.0.0.1:9/plugins.json',
    );
    expect(registryUrlOf({})).toBe(DEFAULT_REGISTRY_URL);
    expect(DEFAULT_REGISTRY_URL).toBe('https://raw.githubusercontent.com/remyShift/kasten-plugins/main/plugins.json');
  });
});
