import Database from 'better-sqlite3';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadSettings, type VaultSettings } from '@/settings/settings';
import { rebuildIndex } from '@/vault-index/index-service';
import { noteView } from './note-data';

const CONFIG = fileURLToPath(new URL('../../../test/fixtures/config.json', import.meta.url));
const db = new Database(':memory:');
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

  it('lists link targets that match no note', async () => {
    const db2 = new Database(':memory:');
    await rebuildIndex(db2, settings);
    db2.prepare("INSERT INTO links (src, target, target_path, embed) VALUES ('Inbox/idea.md', 'Ghost', NULL, 0)").run();
    expect((await noteView(db2, settings.vaultDir, 'Inbox/idea.md'))?.unresolved).toEqual(['Ghost']);
  });

  it('returns null for a note that is not in the index', async () => {
    expect(await noteView(db, settings.vaultDir, 'Templates/Daily.md')).toBeNull();
    expect(await noteView(db, settings.vaultDir, 'Missing.md')).toBeNull();
  });

  it('returns null for a path that escapes the vault', async () => {
    expect(await noteView(db, settings.vaultDir, '../config.json')).toBeNull();
  });
});
