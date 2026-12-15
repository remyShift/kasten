import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localServer, type LocalServer } from '@/testing/http-server';
import { fetchBytes } from './downloads';

let source: LocalServer;
let target: LocalServer;
beforeEach(async () => {
  source = await localServer();
  target = await localServer({ '/file': { body: 'reached' } });
});
afterEach(async () => {
  await source.close();
  await target.close();
});

const redirectTo = (location: string) => source.serve('/start', { status: 302, headers: { location } });
const fetched = async () => {
  const bytes = await fetchBytes(`${source.url}/start`, 1024, 5000);
  return bytes && new TextDecoder().decode(bytes);
};

describe('fetchBytes', () => {
  it('follows a redirect to an address it may reach', async () => {
    redirectTo(`${target.url}/file`);
    expect(await fetched()).toBe('reached');
  });

  it('never sends a request a redirect points to an address it may not reach', async () => {
    // The same server under a name the rule refuses: 0.0.0.0 reaches this machine, but is no loopback name.
    redirectTo(`http://0.0.0.0:${new URL(target.url).port}/file`);
    expect(await fetched()).toBeNull();
    expect(target.requested).toEqual([]);
  });

  it('gives up after a few redirects', async () => {
    redirectTo(`${source.url}/start`);
    expect(await fetched()).toBeNull();
  });
});
