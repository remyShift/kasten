import { appendFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { indexVault } from '@/testing/temp-vault';

// The note changes on disk between each read and its write: an editor saving without a pause.
vi.mock('@/authoring/writer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/authoring/writer')>();
  return {
    ...actual,
    updateNote: async (...args: Parameters<typeof actual.updateNote>) => {
      appendFileSync(join(args[0], args[1]), 'typed ');
      return actual.updateNote(...args);
    },
  };
});
const { answerPluginRequest } = await import('./plugin-requests');

it('answers a note that keeps changing with a 409 the plugin can read, and writes nothing', async () => {
  const note = '---\nstatus: Spotted\n---\nBody ';
  const vault = await indexVault({ 'Jobs/Acme.md': note });
  const answer = await answerPluginRequest(
    vault,
    { folder: 'Jobs', apiVersion: 1 },
    { type: 'setProperties', path: 'Jobs/Acme.md', set: { status: 'Applied' }, expect: { status: 'Spotted' } },
  );
  expect(answer).toEqual({ status: 409, body: { error: expect.any(String) } });
  expect(readFileSync(join(vault.vaultDir, 'Jobs/Acme.md'), 'utf8')).toBe(`${note}typed typed `);
});
