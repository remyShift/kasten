import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

// The note changes on disk between the read and the write, once: a body edit landing in those milliseconds.
let raced = false;
vi.mock('./writer', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./writer')>();
  return {
    ...actual,
    updateNote: async (...args: Parameters<typeof actual.updateNote>) => {
      if (!raced) {
        raced = true;
        writeFileSync(join(args[0], args[1]), '---\nstatus: To do\n---\nBody edited meanwhile');
      }
      return actual.updateNote(...args);
    },
  };
});
const { updateTask } = await import('./properties');
const { siteVault } = await import('./site-vault');

it('reads the note again and retries once when it changed during the write', async () => {
  const vault = mkdtempSync(join(tmpdir(), 'kasten-retry-'));
  mkdirSync(join(vault, 'Projects', 'Site'), { recursive: true });
  writeFileSync(join(vault, 'Projects', 'Site', 'Plan.md'), '---\nstatus: To do\n---\nBody');
  await updateTask(siteVault(vault), 'Projects/Site/Plan.md', { set: { owner: 'me' }, expect: { owner: null } });
  expect(readFileSync(join(vault, 'Projects', 'Site', 'Plan.md'), 'utf8')).toBe(
    '---\nstatus: To do\nowner: me\n---\nBody edited meanwhile',
  );
});
