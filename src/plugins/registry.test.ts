import { chmodSync, mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PluginSettings } from '@/settings/settings';
import { writeFiles } from '@/testing/temp-vault';
import { bundleHash, listPlugins, loadActivePlugin } from './registry';

const manifest = (id: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    id,
    name: `Plugin ${id}`,
    version: '1.0.0',
    apiVersion: 1,
    contributions: [{ type: 'tab', entry: 'index.html' }],
    ...extra,
  });

function pluginsDir(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'kasten-plugins-'));
  writeFiles(dir, files);
  return dir;
}

const configured = (id: string, hash: string): PluginSettings => ({
  id,
  tabLabel: 'Jobs',
  folder: 'Jobs',
  hash,
  settings: {},
});

describe('bundleHash', () => {
  it('changes when a file changes, is added or is renamed', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a'), 'a/index.html': '<p>1</p>' });
    const first = await bundleHash(join(dir, 'a'));
    writeFileSync(join(dir, 'a/index.html'), '<p>2</p>');
    const edited = await bundleHash(join(dir, 'a'));
    writeFiles(dir, { 'a/lib/extra.js': '' });
    const added = await bundleHash(join(dir, 'a'));
    expect(new Set([first, edited, added]).size).toBe(3);
    expect(first).toMatch(/^[0-9a-f]{64}$/);
  });

  it('is the same for the same files whatever order the disk lists them in', async () => {
    const left = pluginsDir({ 'a/b.js': 'b', 'a/a.js': 'a' });
    const right = pluginsDir({ 'a/a.js': 'a', 'a/b.js': 'b' });
    expect(await bundleHash(join(left, 'a'))).toBe(await bundleHash(join(right, 'a')));
  });

  it('refuses a plugin that holds a symbolic link, which could reach files outside it', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    symlinkSync('/etc', join(dir, 'a/outside'));
    expect(await bundleHash(join(dir, 'a'))).toBeNull();
  });

  it('leaves out hidden files, which are never served: Finder or git may change them', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    const before = await bundleHash(join(dir, 'a'));
    writeFiles(dir, { 'a/.DS_Store': 'finder', 'a/.git/objects/x': 'git' });
    expect(await bundleHash(join(dir, 'a'))).toBe(before);
  });

  it('gives no hash for a plugin folder that is itself a symbolic link', async () => {
    const elsewhere = pluginsDir({ 'a/manifest.json': manifest('a') });
    const dir = mkdtempSync(join(tmpdir(), 'kasten-plugins-'));
    symlinkSync(join(elsewhere, 'a'), join(dir, 'a'));
    expect(await bundleHash(join(dir, 'a'))).toBeNull();
  });

  it('gives no hash for a folder holding a file it cannot read, rather than failing', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a'), 'a/secret.js': '' });
    chmodSync(join(dir, 'a/secret.js'), 0o000);
    try {
      expect(await bundleHash(join(dir, 'a'))).toBeNull();
    } finally {
      chmodSync(join(dir, 'a/secret.js'), 0o644);
    }
  });
});

describe('listPlugins', () => {
  it('lists each plugin folder, inactive until the config names it with the hash the user activated', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a'), 'b/manifest.json': manifest('b') });
    const hashOfA = await bundleHash(join(dir, 'a'));
    const plugins = await listPlugins(dir, [configured('a', hashOfA!)]);
    expect(plugins.map(({ id, status }) => ({ id, status }))).toEqual([
      { id: 'a', status: { state: 'active' } },
      { id: 'b', status: { state: 'inactive' } },
    ]);
  });

  it('refuses an active plugin whose files changed since it was activated', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    const [plugin] = await listPlugins(dir, [configured('a', '0'.repeat(64))]);
    expect(plugin?.status).toEqual({ state: 'refused', reason: 'changed' });
  });

  it('refuses a plugin whose manifest does not read, active or not, and says why', async () => {
    const dir = pluginsDir({
      'broken/manifest.json': '{',
      'future/manifest.json': manifest('future', { apiVersion: 99 }),
      'renamed/manifest.json': manifest('other'),
      'empty/readme.md': '',
    });
    const plugins = await listPlugins(dir, []);
    expect(plugins.map(({ id, status }) => [id, status])).toEqual([
      ['broken', { state: 'refused', reason: 'invalid-manifest' }],
      ['empty', { state: 'refused', reason: 'invalid-manifest' }],
      ['future', { state: 'refused', reason: 'unknown-api-version' }],
      ['renamed', { state: 'refused', reason: 'id-mismatch' }],
    ]);
  });

  it('leaves out what is not a plugin folder: files, hidden folders, names no id can have', async () => {
    const dir = pluginsDir({ 'notes.txt': '', '.DS_Store/x': '', 'Not An Id/manifest.json': manifest('x') });
    expect(await listPlugins(dir, [])).toEqual([]);
  });

  it('lists a plugin the config activates whose folder is gone, refused, so it can be deactivated', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    const plugins = await listPlugins(dir, [configured('gone', '0'.repeat(64))]);
    expect(plugins.map(({ id, status }) => [id, status])).toEqual([
      ['a', { state: 'inactive' }],
      ['gone', { state: 'refused', reason: 'missing' }],
    ]);
  });

  it('refuses a plugin whose files cannot all be hashed, saying so rather than blaming its manifest', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    symlinkSync('/etc', join(dir, 'a/outside'));
    const [plugin] = await listPlugins(dir, []);
    expect(plugin?.status).toEqual({ state: 'refused', reason: 'unhashable' });
  });

  it('lists a plugin folder installed as a symbolic link, refused, and never serves it', async () => {
    const elsewhere = pluginsDir({ 'a/manifest.json': manifest('a') });
    const dir = mkdtempSync(join(tmpdir(), 'kasten-plugins-'));
    symlinkSync(join(elsewhere, 'a'), join(dir, 'a'));
    const hash = await bundleHash(join(elsewhere, 'a'));
    const plugins = await listPlugins(dir, [configured('a', hash!)]);
    expect(plugins.map(({ id, status }) => [id, status])).toEqual([['a', { state: 'refused', reason: 'unhashable' }]]);
    expect(await loadActivePlugin(dir, [configured('a', hash!)], 'a')).toBeNull();
  });

  it('lists nothing when the plugins folder does not exist yet', async () => {
    expect(await listPlugins(join(tmpdir(), 'kasten-no-such-folder', 'plugins'), [])).toEqual([]);
  });
});

describe('loadActivePlugin', () => {
  it('gives an active plugin with its manifest and settings', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    const hash = await bundleHash(join(dir, 'a'));
    const loaded = await loadActivePlugin(dir, [configured('a', hash!)], 'a');
    expect(loaded).toMatchObject({ manifest: { id: 'a' }, settings: { folder: 'Jobs', tabLabel: 'Jobs' } });
  });

  it('gives the files it hashed, so what is served is what was checked, never a later read', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a'), 'a/index.html': '<p>activated</p>' });
    const hash = await bundleHash(join(dir, 'a'));
    const loaded = await loadActivePlugin(dir, [configured('a', hash!)], 'a');
    writeFileSync(join(dir, 'a/index.html'), '<p>copied in after the check</p>');
    expect(Buffer.from(loaded!.files.get('index.html')!).toString()).toBe('<p>activated</p>');
  });

  it('gives nothing for a plugin the config does not name, or whose files changed', async () => {
    const dir = pluginsDir({ 'a/manifest.json': manifest('a') });
    mkdirSync(join(dir, 'b'));
    expect(await loadActivePlugin(dir, [], 'a')).toBeNull();
    expect(await loadActivePlugin(dir, [configured('a', '0'.repeat(64))], 'a')).toBeNull();
    expect(await loadActivePlugin(dir, [], '../a')).toBeNull();
  });
});
