import picomatch from 'picomatch';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { SourceFile } from './graph-builder';

/** Reads every markdown note of the vault. Hidden folders (.obsidian, .git, .trash...) are always skipped. */
export async function scanVaultFiles(vaultDir: string, exclude: string[]): Promise<SourceFile[]> {
  const isExcluded = picomatch(exclude.length > 0 ? exclude : ['!**'], { dot: true });
  const files: SourceFile[] = [];
  async function walk(dir: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      // NFC so paths match link targets typed in notes, whatever the file system stores.
      const rel = relative(vaultDir, full).normalize('NFC');
      if (entry.isDirectory()) {
        if (!isExcluded(`${rel}/`)) await walk(full);
      } else if (entry.name.endsWith('.md') && !isExcluded(rel)) {
        const [raw, info] = await Promise.all([readFile(full, 'utf8'), stat(full)]);
        files.push({ relativePath: rel, raw, mtimeMs: info.mtimeMs });
      }
    }
  }
  await walk(vaultDir);
  return files;
}
