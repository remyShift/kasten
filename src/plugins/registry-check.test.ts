import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { tarGz } from '@/testing/tar-archive';
import { writeFiles } from '@/testing/temp-vault';
import { readPluginArchive } from './plugin-archive';
import { readManifest } from './manifest';
import { bundleHash, hashOfFiles } from './registry';

// The registry repository (remyShift/kasten-plugins) checks pull requests with its own copy of the
// archive reader and the hash (ADR 0033): both must agree with Kasten's, or a merged entry would never
// install. Its check script is named by KASTEN_REGISTRY_SCRIPT: Kasten's CI checks the registry out for
// it, and the registry's CI checks Kasten out to run this file against its own script.
const SCRIPT = process.env.KASTEN_REGISTRY_SCRIPT ? resolve(process.env.KASTEN_REGISTRY_SCRIPT) : '';
const runScript = (...args: string[]) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });

function archiveFile(bytes: Uint8Array): string {
  const path = join(mkdtempSync(join(tmpdir(), 'kasten-registry-check-')), 'plugin.tar.gz');
  writeFileSync(path, bytes);
  return path;
}

describe.skipIf(!SCRIPT)("the registry's check script", () => {
  it('hashes an archive made by the system tar as Kasten hashes the folder it came from', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'kasten-registry-plugin-'));
    writeFiles(folder, {
      'manifest.json': '{"id":"jobs"}',
      'index.html': '<p>jobs</p>',
      'assets/index-Ab12.js': 'console.log(1)',
      '.DS_Store': 'finder',
    });
    const archive = join(mkdtempSync(join(tmpdir(), 'kasten-registry-out-')), 'jobs.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', folder, '.']);
    const printed = runScript('--hash', archive);
    expect(printed.status).toBe(0);
    expect(printed.stdout.trim()).toBe(await bundleHash(folder));
    expect(printed.stdout.trim()).toBe(hashOfFiles(readPluginArchive(new Uint8Array(readFileSync(archive)))!));
  });

  it.each([
    ['a symbolic link', [{ path: 'link', type: '2', linkTarget: '/etc/passwd' }]],
    ['a path that climbs out', [{ path: '../outside.js', content: 'x' }]],
    [
      'the same path twice',
      [
        { path: 'a.js', content: '1' },
        { path: './a.js', content: '2' },
      ],
    ],
    [
      'two names a macOS disk takes for one',
      [
        { path: 'README.md', content: '1' },
        { path: 'readme.md', content: '2' },
      ],
    ],
    [
      'one folder spelt two ways',
      [
        { path: 'lib/a.js', content: '1' },
        { path: 'Lib/b.js', content: '2' },
      ],
    ],
    [
      'a folder a macOS disk takes for a file',
      [
        { path: 'Lib', content: '1' },
        { path: 'lib/x.js', content: '2' },
      ],
    ],
    [
      'a file and a folder of the same name',
      [
        { path: 'lib', content: '1' },
        { path: 'lib/x.js', content: '2' },
      ],
    ],
  ])('refuses %s, as Kasten does', (_, entries) => {
    const archive = tarGz(entries);
    expect(readPluginArchive(archive)).toBeNull();
    expect(runScript('--hash', archiveFile(archive)).status).toBe(1);
  });

  it('names what is wrong in an entry', () => {
    const index = join(mkdtempSync(join(tmpdir(), 'kasten-registry-index-')), 'plugins.json');
    writeFileSync(index, JSON.stringify({ plugins: [{ id: 'Jobs', name: 'Jobs', archive: 'http://x/a.tar.gz' }] }));
    const checked = runScript(index);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain('"id" is lower case');
    expect(checked.stderr).toContain('"archive" is an https address');
    expect(checked.stderr).toContain('"hash" is a sha-256');
    expect(checked.stderr).toContain('"apiVersion" is one Kasten speaks');
  });

  it('checks again an entry whose archive or version moved, even with the same hash', () => {
    const entry = {
      id: 'jobs',
      name: 'Jobs',
      author: 'Someone',
      description: 'Offers.',
      repository: 'https://github.com/someone/jobs',
      version: '1.0.0',
      archive: 'https://registry.invalid/jobs-1.0.0.tar.gz',
      apiVersion: 1,
      hash: 'a'.repeat(64),
    };
    const folder = mkdtempSync(join(tmpdir(), 'kasten-registry-pin-'));
    const write = (name: string, plugins: unknown[]) => {
      writeFileSync(join(folder, name), JSON.stringify({ plugins }));
      return join(folder, name);
    };
    const base = write('base.json', [entry]);
    expect(runScript(write('same.json', [entry]), base).status).toBe(0);
    const moved = runScript(
      write('moved.json', [{ ...entry, archive: 'https://registry.invalid/other.tar.gz' }]),
      base,
    );
    expect(moved.status).toBe(1);
    expect(moved.stderr).toContain('does not download');
    expect(runScript(write('bumped.json', [{ ...entry, version: '1.0.1' }]), base).status).toBe(1);
  });

  const tab = [{ type: 'tab', entry: 'index.html' }];
  const base = { id: 'jobs', name: 'Jobs', version: '1.0.0', apiVersion: 1, contributions: tab };
  it.each([
    ['a manifest Kasten reads', base],
    ['settings with labels by locale', { ...base, settings: [{ key: 'greeting', label: { en: 'Hi', fr: 'Salut' } }] }],
    ['no name', { ...base, name: undefined }],
    ['an empty name', { ...base, name: '' }],
    ['an API Kasten does not speak', { ...base, apiVersion: 99 }],
    ['two contributions', { ...base, contributions: [...tab, ...tab] }],
    ['a setting named folder', { ...base, settings: [{ key: 'folder' }] }],
    ['a setting named tabLabel', { ...base, settings: [{ key: 'tabLabel' }] }],
    ['settings set to null', { ...base, settings: null }],
    ['a setting whose label is null', { ...base, settings: [{ key: 'greeting', label: null }] }],
    ['a malformed setting key', { ...base, settings: [{ key: '1 bad' }] }],
  ])('refuses %s exactly when Kasten does', (_, manifest) => {
    const files = { 'manifest.json': JSON.stringify(manifest), 'index.html': '<p>jobs</p>' };
    const archive = archiveFile(tarGz(Object.entries(files).map(([path, content]) => ({ path, content }))));
    const hash = hashOfFiles(
      new Map(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)])),
    );
    const entry = join(mkdtempSync(join(tmpdir(), 'kasten-registry-entry-')), 'entry.json');
    writeFileSync(entry, JSON.stringify({ id: 'jobs', version: '1.0.0', apiVersion: 1, hash }));
    const kastenReads = readManifest(files['manifest.json'], 'jobs').ok;
    expect(runScript('--entry', entry, archive).status === 0).toBe(kastenReads);
  });

  it("refuses an entry whose apiVersion is not its manifest's", () => {
    const files = { 'manifest.json': JSON.stringify(base), 'index.html': '<p>jobs</p>' };
    const archive = archiveFile(tarGz(Object.entries(files).map(([path, content]) => ({ path, content }))));
    const hash = hashOfFiles(
      new Map(Object.entries(files).map(([path, text]) => [path, new TextEncoder().encode(text)])),
    );
    const entry = join(mkdtempSync(join(tmpdir(), 'kasten-registry-entry-')), 'entry.json');
    writeFileSync(entry, JSON.stringify({ id: 'jobs', version: '1.0.0', apiVersion: 2, hash }));
    const checked = runScript('--entry', entry, archive);
    expect(checked.status).toBe(1);
    expect(checked.stderr).toContain("not the entry's");
  });

  it('runs from a folder whose name has a space, as an author may clone the registry', () => {
    const folder = join(mkdtempSync(join(tmpdir(), 'kasten-registry-')), 'My Plugins');
    mkdirSync(folder);
    const copy = join(folder, 'check-entries.mjs');
    copyFileSync(SCRIPT, copy);
    const archive = archiveFile(tarGz([{ path: 'index.html', content: 'x' }]));
    const printed = spawnSync(process.execPath, [copy, '--hash', archive], { encoding: 'utf8' });
    expect(printed.stdout.trim()).toMatch(/^[0-9a-f]{64}$/);
  });
});
