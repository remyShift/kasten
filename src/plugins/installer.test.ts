import { existsSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localServer, type LocalServer } from '@/testing/http-server';
import { tarGz, type TarEntry } from '@/testing/tar-archive';
import { writeFiles } from '@/testing/temp-vault';
import { folderOwnership, installPlugin, removePlugin } from './installer';
import type { RegistryEntry } from './registry-index';
import { bundleHash, hashOfFiles, listPlugins } from './registry';

const manifest = (version: string, id = 'jobs') =>
  JSON.stringify({ id, name: 'Jobs', version, apiVersion: 1, contributions: [{ type: 'tab', entry: 'index.html' }] });

const bundle = (version: string, id = 'jobs'): TarEntry[] => [
  { path: './manifest.json', content: manifest(version, id) },
  { path: './index.html', content: `<p>${version}</p>` },
  { path: './assets/app.js', content: `console.log('${version}')` },
];

const hashOf = (entries: TarEntry[]) =>
  hashOfFiles(
    new Map(entries.map(({ path, content }) => [path.replace(/^\.\//, ''), new TextEncoder().encode(String(content))])),
  );

let server: LocalServer;
let plugins: string;

beforeEach(async () => {
  server = await localServer();
  plugins = join(mkdtempSync(join(tmpdir(), 'kasten-data-')), 'plugins');
});
afterEach(() => server.close());

/** The registry's entry for this version, its archive served at the address the entry names. */
function published(version: string, entries = bundle(version), hash = hashOf(entries)): RegistryEntry {
  server.serve(`/jobs-${version}.tar.gz`, { body: tarGz(entries) });
  return {
    id: 'jobs',
    name: 'Jobs',
    author: 'Someone',
    description: 'Offers by day of arrival.',
    repository: 'https://github.com/someone/kasten-jobs',
    version,
    archive: `${server.url}/jobs-${version}.tar.gz`,
    apiVersion: 1,
    hash,
  };
}

const folder = () => join(plugins, 'jobs');
const leftovers = () => (existsSync(plugins) ? readdirSync(plugins).filter((name) => name !== 'jobs') : []);

describe('installPlugin', () => {
  it('writes the files the registry pinned, which then hash as the entry says and wait to be activated', async () => {
    const entry = published('1.0.0');
    expect(await installPlugin(plugins, entry)).toEqual({ ok: true });
    expect(readFileSync(join(folder(), 'assets/app.js'), 'utf8')).toBe("console.log('1.0.0')");
    expect(await bundleHash(folder())).toBe(entry.hash);
    const [listed] = await listPlugins(plugins, []);
    expect(listed).toMatchObject({ id: 'jobs', hash: entry.hash, status: { state: 'inactive' } });
    expect(await folderOwnership(plugins, 'jobs')).toEqual({ state: 'installed', entry });
    expect(leftovers()).toEqual([]);
  });

  it('writes nothing when the archive does not hash as the registry pinned it', async () => {
    const entry = published('1.0.0', bundle('1.0.0'), 'b'.repeat(64));
    expect(await installPlugin(plugins, entry)).toEqual({ ok: false, reason: 'hash-mismatch' });
    expect(existsSync(folder())).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it("refuses an archive whose manifest is not the entry's plugin, at the entry's version", async () => {
    expect(await installPlugin(plugins, published('1.0.0', bundle('1.0.1')))).toEqual({
      ok: false,
      reason: 'manifest-mismatch',
    });
    expect(await installPlugin(plugins, published('1.0.0', bundle('1.0.0', 'other')))).toEqual({
      ok: false,
      reason: 'manifest-mismatch',
    });
    expect(existsSync(folder())).toBe(false);
  });

  it('says a plugin the registry lists on an API this Kasten does not speak needs a newer Kasten, before any download', async () => {
    const entry = { ...published('2.0.0'), apiVersion: 99 };
    expect(await installPlugin(plugins, entry)).toEqual({ ok: false, reason: 'needs-newer-kasten' });
    expect(server.requested).toEqual([]);
    expect(existsSync(folder())).toBe(false);
  });

  it('refuses an archive whose manifest speaks another API than the entry lists', async () => {
    const entries: TarEntry[] = [
      {
        path: 'manifest.json',
        content: JSON.stringify({
          id: 'jobs',
          name: 'Jobs',
          version: '2.0.0',
          apiVersion: 99,
          contributions: [{ type: 'tab', entry: 'index.html' }],
        }),
      },
      { path: 'index.html', content: '<p>2</p>' },
    ];
    expect(await installPlugin(plugins, published('2.0.0', entries))).toEqual({
      ok: false,
      reason: 'manifest-mismatch',
    });
  });

  it('refuses an archive that does not read, and one it cannot download', async () => {
    const entry = published('1.0.0');
    server.serve('/jobs-1.0.0.tar.gz', { body: '<html>Release not found</html>' });
    expect(await installPlugin(plugins, entry)).toEqual({ ok: false, reason: 'unreadable-archive' });
    server.serve('/jobs-1.0.0.tar.gz', { status: 404 });
    expect(await installPlugin(plugins, entry)).toEqual({ ok: false, reason: 'unreachable' });
    expect(existsSync(folder())).toBe(false);
  });

  it('never writes over a folder the user put there by hand', async () => {
    writeFiles(plugins, { 'jobs/manifest.json': manifest('0.1.0'), 'jobs/index.html': 'mine' });
    expect(await installPlugin(plugins, published('1.0.0'))).toEqual({ ok: false, reason: 'not-installed-here' });
    expect(readFileSync(join(folder(), 'index.html'), 'utf8')).toBe('mine');
    expect(await folderOwnership(plugins, 'jobs')).toEqual({ state: 'by-hand' });
  });

  it('never writes over a folder put there by hand while its archive was downloading', async () => {
    const entry = published('1.0.0');
    const archive = tarGz(bundle('1.0.0'));
    server.serve('/jobs-1.0.0.tar.gz', {
      body: archive,
      beforeAnswer: () => writeFiles(plugins, { 'jobs/index.html': 'mine' }),
    });
    expect(await installPlugin(plugins, entry)).toEqual({ ok: false, reason: 'not-installed-here' });
    expect(readFileSync(join(folder(), 'index.html'), 'utf8')).toBe('mine');
    expect(leftovers()).toEqual([]);
  });

  it("updates a plugin it installed to the registry's new version", async () => {
    await installPlugin(plugins, published('1.0.0'));
    const next = published('1.1.0');
    expect(await installPlugin(plugins, next)).toEqual({ ok: true });
    expect(readFileSync(join(folder(), 'index.html'), 'utf8')).toBe('<p>1.1.0</p>');
    expect(await folderOwnership(plugins, 'jobs')).toEqual({ state: 'installed', entry: next });
    expect(leftovers()).toEqual([]);
  });

  it('keeps the installed version when the new one is refused', async () => {
    await installPlugin(plugins, published('1.0.0'));
    expect(await installPlugin(plugins, published('1.1.0', bundle('1.1.0'), 'c'.repeat(64)))).toMatchObject({
      ok: false,
    });
    expect(readFileSync(join(folder(), 'index.html'), 'utf8')).toBe('<p>1.0.0</p>');
  });

  it('leaves alone a plugin it installed whose files the user changed since', async () => {
    await installPlugin(plugins, published('1.0.0'));
    writeFileSync(join(folder(), 'index.html'), 'edited');
    expect(await installPlugin(plugins, published('1.1.0'))).toEqual({ ok: false, reason: 'not-installed-here' });
    expect(readFileSync(join(folder(), 'index.html'), 'utf8')).toBe('edited');
    expect(await folderOwnership(plugins, 'jobs')).toEqual({ state: 'by-hand' });
  });

  it('installs one plugin at a time: two clicks on Install leave one folder', async () => {
    const entry = published('1.0.0');
    const outcomes = await Promise.all([installPlugin(plugins, entry), installPlugin(plugins, entry)]);
    expect(outcomes).toEqual([{ ok: true }, { ok: true }]);
    expect(await bundleHash(folder())).toBe(entry.hash);
    expect(leftovers()).toEqual([]);
  });
});

describe('a disk that refuses the write', () => {
  it('says so rather than failing', async () => {
    writeFileSync(join(plugins, '..', 'blocked'), 'a file where the plugins folder would be');
    const blocked = join(plugins, '..', 'blocked');
    expect(await installPlugin(blocked, published('1.0.0'))).toEqual({ ok: false, reason: 'write-failed' });
  });
});

describe('removePlugin', () => {
  it('removes a plugin it installed', async () => {
    await installPlugin(plugins, published('1.0.0'));
    expect(await removePlugin(plugins, 'jobs', [])).toEqual({ ok: true });
    expect(existsSync(folder())).toBe(false);
    expect(await folderOwnership(plugins, 'jobs')).toEqual({ state: 'absent' });
    expect(leftovers()).toEqual([]);
  });

  it('keeps a plugin the config activates: it is deactivated first', async () => {
    await installPlugin(plugins, published('1.0.0'));
    expect(await removePlugin(plugins, 'jobs', ['jobs'])).toEqual({ ok: false, reason: 'active' });
    expect(existsSync(folder())).toBe(true);
  });

  it('keeps a folder put there by hand, and says when there is nothing to remove', async () => {
    writeFiles(plugins, { 'jobs/manifest.json': manifest('0.1.0') });
    expect(await removePlugin(plugins, 'jobs', [])).toEqual({ ok: false, reason: 'not-installed-here' });
    expect(existsSync(folder())).toBe(true);
    expect(await removePlugin(plugins, 'absent', [])).toEqual({ ok: false, reason: 'not-installed-here' });
  });
});
