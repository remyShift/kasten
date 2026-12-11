import { describe, expect, it } from 'vitest';
import { isAllowedOrigin, isLoopbackHost } from './loopback';

describe('isLoopbackHost', () => {
  it.each(['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3200', '[::1]', '[::1]:3000', 'LOCALHOST:80'])('accepts %s', (host) => {
    expect(isLoopbackHost(host)).toBe(true);
  });

  it.each(['192.168.0.12:3000', 'evil.example', 'localhost.evil.example', '127.0.0.1.nip.io', '', null])('refuses %s', (host) => {
    expect(isLoopbackHost(host)).toBe(false);
  });
});

describe('isAllowedOrigin', () => {
  it('accepts a request without Origin (same-origin GET, curl) or from the page itself', () => {
    expect(isAllowedOrigin(null, '127.0.0.1:3000')).toBe(true);
    expect(isAllowedOrigin('http://127.0.0.1:3000', '127.0.0.1:3000')).toBe(true);
    expect(isAllowedOrigin('http://localhost:3000', 'LOCALHOST:3000')).toBe(true);
  });

  it.each([
    ['another site', 'https://evil.example'],
    ['another app on this machine', 'http://127.0.0.1:8080'],
    ['an opaque origin', 'null'],
    ['a malformed origin', 'not a url'],
  ])('refuses %s', (_case, origin) => {
    expect(isAllowedOrigin(origin, '127.0.0.1:3000')).toBe(false);
  });
});
