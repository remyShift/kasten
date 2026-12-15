import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { tarGz } from '@/testing/tar-archive';
import { writeFiles } from '@/testing/temp-vault';
import { readPluginArchive } from './plugin-archive';
import { bundleHash, hashOfFiles } from './registry';

const text = (files: ReadonlyMap<string, Uint8Array> | null, path: string) =>
  files && new TextDecoder().decode(files.get(path));

describe('readPluginArchive', () => {
  it('reads an archive made by the system tar, its files hashing as the folder they came from', async () => {
    const folder = mkdtempSync(join(tmpdir(), 'kasten-archive-'));
    writeFiles(folder, {
      'manifest.json': '{}',
      'index.html': '<p>hi</p>',
      'assets/app-Xy12.js': 'console.log(1)',
      '.DS_Store': 'finder',
    });
    const archive = join(mkdtempSync(join(tmpdir(), 'kasten-archive-out-')), 'plugin.tar.gz');
    execFileSync('tar', ['-czf', archive, '-C', folder, '.']);
    const files = readPluginArchive(new Uint8Array(readFileSync(archive)));
    expect([...files!.keys()].toSorted()).toEqual(['assets/app-Xy12.js', 'index.html', 'manifest.json']);
    expect(text(files, 'assets/app-Xy12.js')).toBe('console.log(1)');
    expect(hashOfFiles(files!)).toBe(await bundleHash(folder));
  });

  it('reads a name longer than a tar header holds, as GNU tar writes it', () => {
    const long = `assets/${'a'.repeat(120)}.js`;
    const files = readPluginArchive(
      tarGz([
        { path: '././@LongLink', type: 'L', content: `${long}\0` },
        { path: long.slice(0, 100), content: 'x' },
      ]),
    );
    expect(text(files, long)).toBe('x');
  });

  it('reads files spread over one folder spelt the same way throughout', () => {
    const files = readPluginArchive(
      tarGz([
        { path: 'Lib/a.js', content: '1' },
        { path: 'Lib/b.js', content: '2' },
      ]),
    );
    expect([...files!.keys()]).toEqual(['Lib/a.js', 'Lib/b.js']);
  });

  it('leaves out hidden files and folders, which the hash leaves out too', () => {
    const files = readPluginArchive(
      tarGz([
        { path: './', type: '5' },
        { path: './._index.html', content: 'apple double' },
        { path: './.git/config', content: '' },
        { path: './index.html', content: 'page' },
      ]),
    );
    expect([...files!.keys()]).toEqual(['index.html']);
  });

  it.each([
    ['a symbolic link', [{ path: 'link', type: '2', linkTarget: '/etc/passwd' }]],
    ['a hard link', [{ path: 'link', type: '1', linkTarget: 'index.html' }]],
    ['a path that climbs out', [{ path: '../outside.js', content: 'x' }]],
    ['an absolute path', [{ path: '/etc/cron.d/x', content: 'x' }]],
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
  ])('refuses an archive holding %s', (_, entries) => {
    expect(readPluginArchive(tarGz(entries))).toBeNull();
  });

  it('reads an archive of many files in a time that grows with their number, not its square', () => {
    const entries = Array.from({ length: 30_000 }, (_, at) => ({ path: `f/${at}.js`, content: '' }));
    const archive = tarGz(entries);
    const started = performance.now();
    expect(readPluginArchive(archive)?.size).toBe(30_000);
    expect(performance.now() - started).toBeLessThan(3_000);
  });

  it('refuses what is not a gzipped tar, or is cut short', () => {
    expect(readPluginArchive(new TextEncoder().encode('<html>Not found</html>'))).toBeNull();
    expect(readPluginArchive(new Uint8Array(gzipSync('not a tar')))).toBeNull();
    const whole = tarGz([{ path: 'index.html', content: 'x'.repeat(2000) }]);
    const cut = gzipSync(gunzipSync(whole).subarray(0, 1024));
    expect(readPluginArchive(new Uint8Array(cut))).toBeNull();
  });

  it('refuses an archive that reads larger than a plugin may be', () => {
    const huge = new Uint8Array(60 * 1024 * 1024);
    expect(readPluginArchive(tarGz([{ path: 'big.bin', content: huge }]))).toBeNull();
  });
});
