import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from './proxy';

const request = (method: string, headers: Record<string, string>) =>
  new NextRequest('http://127.0.0.1:3000/api/drafts', { method, headers: { host: '127.0.0.1:3000', ...headers } });

describe('proxy', () => {
  it('refuses a request addressed to another host', () => {
    expect(proxy(request('GET', { host: 'evil.example' })).status).toBe(403);
  });

  it('refuses a state-changing request sent by another site', () => {
    expect(proxy(request('POST', { origin: 'https://evil.example' })).status).toBe(403);
    expect(proxy(request('POST', { origin: 'http://localhost:8080' })).status).toBe(403);
  });

  it('refuses an edit sent by another site, as any other write', () => {
    expect(proxy(request('PUT', { origin: 'https://evil.example' })).status).toBe(403);
    expect(proxy(request('DELETE', { origin: 'https://evil.example' })).status).toBe(403);
    expect(proxy(request('PUT', { origin: 'http://127.0.0.1:3000' })).headers.get('x-middleware-next')).toBe('1');
  });

  it('lets the app post to itself', () => {
    expect(proxy(request('POST', { origin: 'http://127.0.0.1:3000' })).headers.get('x-middleware-next')).toBe('1');
    expect(proxy(request('POST', {})).headers.get('x-middleware-next')).toBe('1');
  });

  it('answers 400 to a path that is not valid percent-encoding, before any page tries to decode it', () => {
    for (const path of ['/notes/%%', '/drawer/a%E0%A4%A', '/corkboard/100%']) {
      expect(proxy(new NextRequest(`http://127.0.0.1:3000${path}`, { headers: { host: '127.0.0.1:3000' } })).status, path).toBe(400);
    }
    expect(proxy(new NextRequest('http://127.0.0.1:3000/notes/Caf%C3%A9', { headers: { host: '127.0.0.1:3000' } })).headers.get('x-middleware-next')).toBe('1');
  });
});
