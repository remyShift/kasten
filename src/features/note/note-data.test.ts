import { openDatabase } from '@/vault-index/sqlite';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { contentVersion } from '@/authoring/writer';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { rebuildIndex } from '@/vault-index/index-service';
import { indexVault } from '@/testing/temp-vault';
import { noteView } from './note-data';

const CONFIG = fileURLToPath(new URL('../../../test/fixtures/config.json', import.meta.url));
const db = openDatabase(':memory:');
let settings: VaultSettings;

beforeAll(async () => {
  settings = await loadSettings(CONFIG);
  await rebuildIndex(db, settings);
});

describe('noteView', () => {
  it('reads an indexed note from disk with its links', async () => {
    const view = await noteView(db, settings.vaultDir, 'Knowledge/Architecture/CQRS.md');
    expect(view).toMatchObject({
      path: 'Knowledge/Architecture/CQRS.md',
      title: 'CQRS',
      folder: 'Knowledge/Architecture',
      drawer: 'Knowledge',
      tags: ['ddd'],
    });
    expect(view?.body.trim()).toBe('Split reads from writes. See [[Repository]].\n\n![[diagram.png]]');
    expect(view?.backlinks.map((n) => n.title)).toEqual(['Blind spots', 'Repository']);
    expect(view?.outgoing.map((n) => n.title)).toEqual(['Repository']);
    expect(view?.modifiedAt).toBeInstanceOf(Date);
  });

  it('lists link targets that match no note, but not missing embeds', async () => {
    const vault = await indexVault({
      'Inbox/idea.md': 'See [[Ghost]], [[Real]] and ![[missing.png]].',
      'Real.md': 'here',
    });
    expect((await noteView(vault.db, vault.settings.vaultDir, 'Inbox/idea.md'))?.unresolved).toEqual(['Ghost']);
  });

  it('gives the Version of the bytes it read, byte order mark included, for a tick to be checked against', async () => {
    const vault = await indexVault({ 'TODO.md': '- [ ] one' });
    writeFileSync(join(vault.vaultDir, 'TODO.md'), '\uFEFF- [ ] one\n');
    expect((await noteView(vault.db, vault.vaultDir, 'TODO.md'))?.version).toBe(
      contentVersion(Buffer.from('\uFEFF- [ ] one\n')),
    );
  });

  it('reads tags written as one string, split on commas and spaces', async () => {
    const vault = await indexVault({ 'Tagged.md': '---\ntags: a, b c\n---\nBody' });
    expect((await noteView(vault.db, vault.settings.vaultDir, 'Tagged.md'))?.tags).toEqual(['a', 'b', 'c']);
  });

  it('reads a note whose frontmatter stopped being valid YAML since it was indexed, with its body and no tags', async () => {
    const vault = await indexVault({ 'Offer.md': '---\ntags: [job]\n---\nApply before Friday.' });
    writeFileSync(
      join(vault.vaultDir, 'Offer.md'),
      '---\ntags: [job]\ntitle: Offer: frontend\n---\nApply before Friday.',
    );
    expect(await noteView(vault.db, vault.vaultDir, 'Offer.md')).toMatchObject({
      title: 'Offer',
      tags: [],
      body: 'Apply before Friday.',
    });
  });

  it('returns null for a note that is not in the index', async () => {
    expect(await noteView(db, settings.vaultDir, 'Templates/Daily.md')).toBeNull();
    expect(await noteView(db, settings.vaultDir, 'Missing.md')).toBeNull();
  });

  it('returns null for a path that escapes the vault', async () => {
    expect(await noteView(db, settings.vaultDir, '../config.json')).toBeNull();
  });
});
