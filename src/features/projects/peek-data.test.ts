import { describe, expect, it } from 'vitest';
import { bodyVersion } from '@/authoring/properties';
import { indexVault } from '@/testing/temp-vault';
import { taskPeekView } from './peek-data';
import { boardView } from './projects-data';

const files = {
  'Projects/Site/Site.md': '',
  'Projects/Site/Ship.md': '---\nstatus: To do\n---\nSee [[Docs]] and [[Nowhere]].\n',
  'Projects/Site/Docs.md': '---\nstatus: Done\n---\n',
  'Projects/Site/Notes.md': 'Not a task.\n',
  'Inbox/Other.md': '---\nstatus: To do\n---\n',
};

async function peek(path: string) {
  const vault = await indexVault(files);
  const board = (await boardView(vault.db, vault.settings, 'Site'))!;
  return taskPeekView(vault, board, path);
}

describe('the task panel', () => {
  it('gives the card, its body to edit with its version, and the body as markdown with its links resolved', async () => {
    const view = (await peek('Projects/Site/Ship.md'))!;
    expect(view.card.title).toBe('Ship');
    const body = 'See [[Docs]] and [[Nowhere]].\n';
    expect(view.body).toEqual({ body, version: bodyVersion(body) });
    expect(view.markdown).toContain('</notes/Projects/Site/Docs>');
    expect(view.markdown).toContain('#missing');
  });

  it('opens only a task of this board, never another note of the vault', async () => {
    expect(await peek('Projects/Site/Notes.md')).toBeNull();
    expect(await peek('Inbox/Other.md')).toBeNull();
    expect(await peek('Projects/Site/Gone.md')).toBeNull();
  });
});
