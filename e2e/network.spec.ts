import { expect, test } from '@playwright/test';

test('requests addressed to another host are refused', async ({ request }) => {
  const response = await request.get('http://127.0.0.1:3100/notes/Knowledge/Architecture/CQRS', { headers: { host: 'evil.example' } });
  expect(response.status()).toBe(403);
  expect((await request.get('http://127.0.0.1:3100/api/vault-file?path=Images%2Fdiagram.png', { headers: { host: '192.168.0.12:3100' } })).status()).toBe(403);
});

test('requests addressed to this machine are served', async ({ request }) => {
  expect((await request.get('http://127.0.0.1:3100/notes/Knowledge/Architecture/CQRS')).status()).toBe(200);
});
