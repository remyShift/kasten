import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { noteView } from '@/features/note/note-data';
import { backlinks, drawerStats, orphans, searchText } from './graph-queries';
import { indexVault, type IndexedVault } from '@/testing/temp-vault';

const drawerOfNote = async ({ db, vaultDir }: IndexedVault, path: string) =>
  (await noteView(db, vaultDir, path))?.drawer;
const wordsIn = ({ db }: IndexedVault, drawer: string) => drawerStats(db).find((d) => d.drawer === drawer)?.words;

describe('drawers', () => {
  it('by default, one drawer per top-level folder holding notes, biggest first, root notes in none', async () => {
    const vault = await indexVault({
      'Journal/d.md': 'x',
      'Knowledge/a.md': 'x',
      'Knowledge/b/c.md': 'x',
      'Index.md': 'x',
      'Images/x.png': 'png',
    });
    expect(vault.drawers).toEqual([
      { id: 'Knowledge', label: 'Knowledge', key: 'K', folder: 'Knowledge' },
      { id: 'Journal', label: 'Journal', key: 'J', folder: 'Journal' },
    ]);
    expect(await drawerOfNote(vault, 'Knowledge/b/c.md')).toBe('Knowledge');
    expect(await drawerOfNote(vault, 'Index.md')).toBeNull();
  });

  describe('configured drawers', () => {
    const files = { 'Notes/Code/CQRS.md': 'x', 'Notes/Life/day.md': 'x', 'Notes Archive/x.md': 'x', 'Index.md': 'x' };
    const drawers = [
      { label: 'Notes', folder: 'Notes' },
      { label: 'Code', folder: 'Notes/Code', key: 'X' },
    ];

    it('a note goes in the most specific drawer holding it', async () => {
      const vault = await indexVault(files, { drawers });
      expect(await drawerOfNote(vault, 'Notes/Code/CQRS.md')).toBe('Notes/Code');
      expect(await drawerOfNote(vault, 'Notes/Life/day.md')).toBe('Notes');
    });

    it('a sibling folder sharing the name as a prefix is not in the drawer', async () => {
      const vault = await indexVault(files, { drawers });
      expect(await drawerOfNote(vault, 'Notes Archive/x.md')).toBeNull();
      expect(await drawerOfNote(vault, 'Index.md')).toBeNull();
    });

    it('a drawer opens with its own key when given one, else with the first letter of its label', async () => {
      const vault = await indexVault(files, { drawers });
      expect(vault.drawers.map((d) => [d.label, d.key])).toEqual([
        ['Notes', 'N'],
        ['Code', 'X'],
      ]);
    });
  });
});

describe('notes', () => {
  it('take their title from the file name, like Obsidian, and their folder from where they sit', async () => {
    const vault = await indexVault({
      'Knowledge/Architecture/CQRS + Event Sourcing.md': 'Two patterns.',
      'Index.md': 'Root.',
    });
    expect(searchText(vault.db, 'patterns', 5).map((r) => r.title)).toEqual(['CQRS + Event Sourcing']);
    expect(await noteView(vault.db, vault.vaultDir, 'Knowledge/Architecture/CQRS + Event Sourcing.md')).toMatchObject({
      title: 'CQRS + Event Sourcing',
      folder: 'Knowledge/Architecture',
    });
    expect((await noteView(vault.db, vault.vaultDir, 'Index.md'))?.folder).toBe('');
  });
});

describe('word counts', () => {
  it('are zero for an empty note', async () => {
    expect(wordsIn(await indexVault({ 'Empty/a.md': '' }), 'Empty')).toBe(0);
  });

  it('count a contraction as one word', async () => {
    expect(wordsIn(await indexVault({ 'Prose/a.md': "It's the writer's job, isn't it?" }), 'Prose')).toBe(6);
  });

  it('skip code blocks and count the displayed text of a link, its alias when it has one', async () => {
    const vault = await indexVault({
      'Alias/a.md': 'see [[Domain-Driven Design|DDD]]\n```ts\nconst a = 1\n```',
      'Plain/a.md': 'see [[Domain-Driven Design]]',
    });
    expect(wordsIn(vault, 'Alias')).toBe(2);
    expect(wordsIn(vault, 'Plain')).toBe(3);
  });
});

describe('re-indexing', () => {
  it('a deleted note leaves search, backlinks and orphans', async () => {
    const vault = await indexVault({ 'A.md': 'Ephemeral thought. [[B]]', 'B.md': 'Stays.', 'C.md': 'Alone.' });
    expect(backlinks(vault.db, 'B.md').map((n) => n.title)).toEqual(['A']);
    rmSync(join(vault.vaultDir, 'A.md'));
    expect((await vault.rebuild()).count).toBe(2);
    expect(searchText(vault.db, 'ephemeral', 5)).toEqual([]);
    expect(backlinks(vault.db, 'B.md')).toEqual([]);
    expect(orphans(vault.db).map((n) => n.title)).toEqual(['B', 'C']);
  });

  it('a rebuild that fails keeps the previous index', async () => {
    const vault = await indexVault({ 'A.md': 'Still searchable. [[B]]', 'B.md': 'Target.' });
    rmSync(vault.vaultDir, { recursive: true });
    await expect(vault.rebuild()).rejects.toThrow();
    expect(searchText(vault.db, 'searchable', 5).map((r) => r.title)).toEqual(['A']);
    expect(backlinks(vault.db, 'B.md').map((n) => n.title)).toEqual(['A']);
  });
});
