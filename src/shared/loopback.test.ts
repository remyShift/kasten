import { describe, expect, it } from 'vitest';
import { isLoopbackHost } from './loopback';

describe('isLoopbackHost', () => {
  it.each(['localhost', 'localhost:3000', '127.0.0.1', '127.0.0.1:3200', '[::1]', '[::1]:3000', 'LOCALHOST:80'])('accepts %s', (host) => {
    expect(isLoopbackHost(host)).toBe(true);
  });

  it.each(['192.168.0.12:3000', 'evil.example', 'localhost.evil.example', '127.0.0.1.nip.io', '', null])('refuses %s', (host) => {
    expect(isLoopbackHost(host)).toBe(false);
  });
});
