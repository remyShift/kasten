import { expect, test } from '@playwright/test';

test('requests addressed to another host are refused', async ({ request, baseURL }) => {
  // Straight to the loopback address the server listens on, on the suite's port (KASTEN_E2E_PORT).
  const { port } = new URL(baseURL!);
  const response = await request.get(`http://127.0.0.1:${port}/notes/Knowledge/Architecture/CQRS`, {
    headers: { host: 'evil.example' },
  });
  expect(response.status()).toBe(403);
  expect(
    (
      await request.get(`http://127.0.0.1:${port}/api/vault-file?path=Images%2Fdiagram.png`, {
        headers: { host: `192.168.0.12:${port}` },
      })
    ).status(),
  ).toBe(403);
});

test('no page and no vault file can be framed by another site, and vault files keep their sandbox', async ({
  request,
}) => {
  for (const path of [
    '/',
    '/archivist',
    '/notes/Knowledge/Architecture/CQRS',
    '/api/vault-file?path=Images%2Fdiagram.png',
  ]) {
    const response = await request.get(path);
    expect(response.status(), path).toBe(200);
    expect(response.headers()['x-frame-options'], path).toBe('DENY');
    expect(response.headers()['content-security-policy'], path).toContain("frame-ancestors 'none'");
  }
  const csp = (await request.get('/api/vault-file?path=Images%2Fdiagram.png')).headers()['content-security-policy'];
  expect(csp).toContain('sandbox');
  expect(csp).toContain("default-src 'none'");
});
