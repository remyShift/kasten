import { describe, expect, it } from 'vitest';
import { bodyVersion } from '@/authoring/body-version';
import { contentVersion } from '@/authoring/writer';
import { indexVault } from '@/testing/temp-vault';
import { projectsSourceOf } from '@/testing/projects-source';
import { peekView } from './peek-data';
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
  const board = (await boardView(projectsSourceOf(vault), 'Site'))!;
  return peekView(vault, board, path);
}

describe('the task panel', () => {
  it('gives the card, its body to edit with its version, and the body as markdown with its links resolved', async () => {
    const view = (await peek('Projects/Site/Ship.md'))!;
    expect(view.opened.kind === 'task' && view.opened.card.title).toBe('Ship');
    const body = 'See [[Docs]] and [[Nowhere]].\n';
    expect(view.body).toEqual({ body, version: bodyVersion(body) });
    expect(view.markdown).toContain('</notes/Projects/Site/Docs>');
    expect(view.markdown).toContain('#missing');
  });

  it("gives what deleting the task needs: the note's version as read, and where Obsidian sends a deleted note", async () => {
    const view = (await peek('Projects/Site/Ship.md'))!;
    expect(view.deletion).toEqual({
      version: contentVersion(files['Projects/Site/Ship.md']),
      trash: 'system',
    });
  });

  it('opens a note of the project that is not a task, and says whether it is the project note', async () => {
    const notes = (await peek('Projects/Site/Notes.md'))!;
    expect(notes).toMatchObject({
      opened: { kind: 'note', projectNote: false, note: { title: 'Notes' } },
      deletion: null,
    });
    expect(notes.body?.body).toBe('Not a task.\n');
    expect(await peek('Projects/Site/Site.md')).toMatchObject({
      opened: { kind: 'note', projectNote: true },
    });
  });

  it('opens only a task or a note of this project, never another note of the vault', async () => {
    expect(await peek('Inbox/Other.md')).toBeNull();
    expect(await peek('Projects/Site/Gone.md')).toBeNull();
  });
});
