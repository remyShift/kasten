import { beforeAll, describe, expect, it } from 'vitest';
import { noteView, type NoteView } from '@/features/note/note-data';
import { drawerStats, searchText } from './graph-queries';
import { indexVault, type IndexedVault } from '@/testing/temp-vault';
import { pluck } from './sqlite';

let vault: IndexedVault;
const view = async (path: string) => (await noteView(vault.db, vault.vaultDir, path)) as NoteView;

beforeAll(async () => {
  vault = await indexVault({
    'Knowledge/Architecture/CQRS.md':
      '---\ntags: [ddd]\nsummary: frontmatter words never count\n---\nSplit reads from writes. See [[Repository]] and [[Missing]].',
    'Knowledge/Architecture/Repository.md': 'Links back to [[CQRS]].',
    'A/B/Note.md': '[[../Other]]',
    'A/Other.md': 'Reached from below.',
  });
});

describe('indexing a note', () => {
  it('counts the words of the body, not those of the frontmatter', async () => {
    expect((await view('Knowledge/Architecture/CQRS.md')).words).toBe(8);
    expect(drawerStats(vault.db).find((d) => d.drawer === 'Knowledge')?.words).toBe(12);
  });

  it('searches the body, not the frontmatter', () => {
    expect(searchText(vault.db, 'ddd', 5)).toEqual([]);
    expect(searchText(vault.db, 'frontmatter', 5)).toEqual([]);
    expect(searchText(vault.db, 'split', 5).map((r) => r.title)).toEqual(['CQRS']);
  });

  it('keeps a link to a missing note, beside the links it could resolve', async () => {
    const cqrs = await view('Knowledge/Architecture/CQRS.md');
    expect(cqrs.outgoing.map((n) => n.path)).toEqual(['Knowledge/Architecture/Repository.md']);
    expect(cqrs.unresolved).toEqual(['Missing']);
  });

  it('resolves a ../ link from the folder of the linking note', async () => {
    expect((await view('A/B/Note.md')).outgoing.map((n) => n.path)).toEqual(['A/Other.md']);
    expect((await view('A/Other.md')).backlinks.map((n) => n.path)).toEqual(['A/B/Note.md']);
  });
});

describe('indexing a note whose frontmatter cannot be read', () => {
  it('indexes its body without the frontmatter and with no properties, and the other notes beside it', async () => {
    const broken = await indexVault({
      'Jobs/Offer.md': '---\ntitle: Offer: frontend\n---\nApply before Friday.',
      'Jobs/Other.md': 'Nothing yet.',
    });
    expect(broken.count).toBe(2);
    expect(searchText(broken.db, 'friday', 5).map((found) => found.title)).toEqual(['Offer']);
    expect(searchText(broken.db, 'frontend', 5)).toEqual([]);
    expect(pluck(broken.db.prepare('SELECT properties FROM notes WHERE path = ?')).get('Jobs/Offer.md')).toBe('{}');
    expect(await noteView(broken.db, broken.vaultDir, 'Jobs/Offer.md')).toMatchObject({
      words: 3,
      tags: [],
      body: 'Apply before Friday.',
    });
  });

  it('does the same with a valid one where a YAML alias holds itself', async () => {
    const cyclic = await indexVault({
      'Jobs/Offer.md': '---\na: &a [*a]\ntags: [x]\n---\nApply before Friday.',
      'Jobs/Other.md': '---\nstatus: To do\n---\nNothing yet.',
    });
    const propertiesIn = pluck(cyclic.db.prepare('SELECT properties FROM notes WHERE path = ?'));
    expect(cyclic.count).toBe(2);
    expect(propertiesIn.get('Jobs/Offer.md')).toBe('{}');
    expect(propertiesIn.get('Jobs/Other.md')).toBe('{"status":"To do"}');
    expect(await noteView(cyclic.db, cyclic.vaultDir, 'Jobs/Offer.md')).toMatchObject({
      tags: [],
      body: 'Apply before Friday.',
    });
  });
});
