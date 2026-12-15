import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localServer, type LocalServer } from '@/testing/http-server';
import { tarGz, type TarEntry } from '@/testing/tar-archive';
import { writeFiles } from '@/testing/temp-vault';
import { installPlugin } from './installer';
import { listMarketplace } from './marketplace';
import type { RegistryEntry } from './registry-index';
import { hashOfFiles } from './registry';

let server: LocalServer;
let plugins: string;
beforeEach(async () => {
  server = await localServer();
  plugins = join(mkdtempSync(join(tmpdir(), 'kasten-data-')), 'plugins');
});
afterEach(() => server.close());

function published(id: string, version: string): RegistryEntry {
  const entries: TarEntry[] = [
    {
      path: 'manifest.json',
      content: JSON.stringify({
        id,
        name: id,
        version,
        apiVersion: 1,
        contributions: [{ type: 'tab', entry: 'index.html' }],
      }),
    },
    { path: 'index.html', content: version },
  ];
  server.serve(`/${id}-${version}.tar.gz`, { body: tarGz(entries) });
  const files = new Map(entries.map(({ path, content }) => [path, new TextEncoder().encode(String(content))]));
  return {
    id,
    name: `Plugin ${id}`,
    author: 'Someone',
    description: 'Does a thing.',
    repository: `https://github.com/someone/${id}`,
    version,
    archive: `${server.url}/${id}-${version}.tar.gz`,
    apiVersion: 1,
    hash: hashOfFiles(files),
  };
}

const states = async (entries: RegistryEntry[]) =>
  (await listMarketplace(plugins, entries)).map(({ entry, state, installedVersion }) => [
    entry.id,
    state,
    installedVersion,
  ]);

describe('listMarketplace', () => {
  it("says of each entry whether it is installed, at the registry's version or an older one", async () => {
    const fresh = published('fresh', '1.0.0');
    const current = published('current', '1.0.0');
    await installPlugin(plugins, current);
    await installPlugin(plugins, published('older', '1.0.0'));
    const older = published('older', '2.0.0');
    expect(await states([fresh, current, older])).toEqual([
      ['current', 'installed', '1.0.0'],
      ['fresh', 'available', null],
      ['older', 'update', '1.0.0'],
    ]);
  });

  it('says a version on an API this Kasten does not speak needs a newer Kasten, installed or not', async () => {
    await installPlugin(plugins, published('older', '1.0.0'));
    const newer = (id: string) => ({ ...published(id, '2.0.0'), apiVersion: 99 });
    expect(await states([newer('fresh'), newer('older')])).toEqual([
      ['fresh', 'needs-newer-kasten', null],
      ['older', 'needs-newer-kasten', '1.0.0'],
    ]);
  });

  it("says a folder by the same name is the user's, whether put by hand or changed since its install", async () => {
    writeFiles(plugins, { 'mine/manifest.json': '{}' });
    const changed = published('changed', '1.0.0');
    await installPlugin(plugins, changed);
    writeFileSync(join(plugins, 'changed', 'index.html'), 'edited');
    expect(await states([published('mine', '1.0.0'), changed])).toEqual([
      ['changed', 'by-hand', null],
      ['mine', 'by-hand', null],
    ]);
  });

  it('keeps listing a plugin it installed that the registry withdrew, so it can be removed', async () => {
    await installPlugin(plugins, published('gone', '1.0.0'));
    writeFiles(plugins, { 'by-hand/manifest.json': '{}' });
    expect(await states([])).toEqual([['gone', 'withdrawn', '1.0.0']]);
  });
});
