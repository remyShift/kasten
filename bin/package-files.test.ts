import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/** npm starts slowly on a busy machine, and reads the whole build when there is one. */
const NPM_TIMEOUT_MS = 30_000;
const ROOT = fileURLToPath(new URL('../', import.meta.url));

/** The files `npm pack` would put in the tarball, without the build `prepack` runs first. */
function packedFiles(): string[] {
  const cache = mkdtempSync(join(tmpdir(), 'kasten-npm-'));
  const listing = execFileSync(
    'npm',
    ['pack', '--dry-run', '--json', '--ignore-scripts', '--offline', '--cache', cache],
    {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: Infinity,
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  const [tarball] = JSON.parse(listing) as [{ files: { path: string }[] }];
  return tarball.files.map(({ path }) => path);
}

const sourcesOf = (paths: string[]) => paths.filter((path) => path.startsWith('src/')).toSorted();

describe('the npm package', () => {
  it(
    'holds every source the Obsidian plugin builds from, without the tests or their helpers (ADR 0038)',
    { timeout: NPM_TIMEOUT_MS },
    () => {
      const sources = readdirSync(join(ROOT, 'src'), { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile())
        .map((entry) => join(entry.parentPath, entry.name).slice(ROOT.length))
        .filter((path) => !/\.test\.tsx?$|^src\/testing\/|\.DS_Store$/.test(path));
      const packed = sourcesOf(packedFiles());
      expect(packed).toEqual(sources.toSorted());
      expect(packed).toEqual(
        expect.arrayContaining([
          'src/app/globals.css',
          'src/features/desk/Desk.tsx',
          'src/shared/ui/primitives.css',
          'src/vault-index/graph-changes.ts',
        ]),
      );
    },
  );
});
