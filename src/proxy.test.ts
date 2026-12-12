import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

const request = (method: string, headers: Record<string, string>, path = '/api/drafts') =>
  new NextRequest(`http://127.0.0.1:3000${path}`, { method, headers: { host: '127.0.0.1:3000', ...headers } });

const passes = (response: Response) => response.headers.get('x-middleware-next') === '1';

describe('only this machine is answered (ADR 0005)', () => {
  it.each(['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3200', '[::1]', '[::1]:3000', 'LOCALHOST:80'])(
    'answers a request addressed to %s',
    (host) => {
      expect(passes(proxy(request('GET', { host })))).toBe(true);
    },
  );

  it.each(['192.168.0.12:3000', 'evil.example', 'localhost.evil.example', '127.0.0.1.nip.io', '[::2]:3000'])(
    'refuses a request addressed to %s, so another machine or a rebinding name never reads the vault',
    (host) => {
      expect(proxy(request('GET', { host })).status).toBe(403);
    },
  );

  it('refuses a request without a Host header', () => {
    const headless = new NextRequest('http://127.0.0.1:3000/api/drafts');
    headless.headers.delete('host');
    expect(proxy(headless).status).toBe(403);
  });
});

describe('only the app itself changes things', () => {
  it.each([
    ['another site', 'https://evil.example'],
    ['another app on this machine', 'http://127.0.0.1:8080'],
    ['another loopback port under another name', 'http://localhost:8080'],
    ['an opaque origin', 'null'],
    ['a malformed origin', 'not a url'],
    ['a non-web scheme on the same host', 'ws://127.0.0.1:3000'],
  ])('refuses a write sent by %s', (_case, origin) => {
    for (const method of ['POST', 'PUT', 'DELETE']) expect(proxy(request(method, { origin })).status, method).toBe(403);
  });

  it('lets the app write to itself, whatever the case of its Host, or a client with no Origin such as curl', () => {
    expect(passes(proxy(request('POST', { origin: 'http://127.0.0.1:3000' })))).toBe(true);
    expect(passes(proxy(request('PUT', { origin: 'http://127.0.0.1:3000' })))).toBe(true);
    expect(passes(proxy(request('POST', { host: 'LOCALHOST:3000', origin: 'http://localhost:3000' })))).toBe(true);
    expect(passes(proxy(request('POST', {})))).toBe(true);
  });

  it('lets another site read, since reading changes nothing and the Host check already keeps the network out', () => {
    for (const method of ['GET', 'HEAD', 'OPTIONS'])
      expect(passes(proxy(request(method, { origin: 'https://evil.example' }))), method).toBe(true);
  });
});

describe('paths', () => {
  it('answers 400 to a path that is not valid percent-encoding, before any page tries to decode it', () => {
    for (const path of ['/notes/%%', '/drawer/a%E0%A4%A', '/corkboard/100%']) {
      expect(proxy(request('GET', {}, path)).status, path).toBe(400);
    }
    expect(passes(proxy(request('GET', {}, '/notes/Caf%C3%A9')))).toBe(true);
  });
});
