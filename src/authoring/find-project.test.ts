import { describe, expect, it } from 'vitest';
import { indexVault } from '@/testing/temp-vault';
import { findProject } from './find-project';

const FILES = {
  'Projects/Site/Site.md': '---\ntemplate: "[[Offer]]"\n---\n',
  'Projects/Site/Ship.md': '---\nstatus: To do\n---\n',
  'Projects/Site/Papers/Plan.md': '',
  'Projects/Jobs/Jobs.md': '',
  'Archive/Offer.md': '',
};

const found = async (name: string, files: Record<string, string> = FILES) => findProject(await indexVault(files), name);

describe('a project found by its name', () => {
  it('comes with what its tasks are written from: its folders, its properties and the notes it holds', async () => {
    const project = await found('Site');
    expect(project?.ref).toMatchObject({
      name: 'Site',
      folder: 'Projects/Site',
      root: 'Projects',
      properties: { template: '[[Offer]]' },
    });
    expect(project?.ref.notes?.toSorted()).toEqual([
      'Projects/Site/Papers/Plan.md',
      'Projects/Site/Ship.md',
      'Projects/Site/Site.md',
    ]);
  });

  it("finds a note by a link's target, as the vault's own links do", async () => {
    const project = await found('Site');
    expect(project?.ref.findNote?.('Offer')).toBe('Archive/Offer.md');
    expect(project?.ref.findNote?.('Nowhere')).toBeNull();
  });

  it('comes with its board', async () => {
    expect((await found('Site'))?.board.tasks.map((task) => task.title)).toEqual(['Ship']);
  });

  it.each(['Gone', '', 'Site/Papers', '.obsidian'])('is none for a name no project has: "%s"', async (name) => {
    expect(await found(name)).toBeNull();
  });

  it('is none in a vault without a projects folder', async () => {
    expect(await found('Site', { 'Site/Site.md': '' })).toBeNull();
  });
});
