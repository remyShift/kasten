import picomatch from 'picomatch';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { SourceFile } from './graph-builder';

/**
 * Visits every visible file of the vault. Hidden folders and files (.obsidian, .git, .trash...)
 * are always skipped, and so are symbolic links, which could point outside the vault.
 */
async function walkVault(vaultDir: string, exclude: string[], visit: (relativePath: string, absolutePath: string) => Promise<void> | void) {
  const isExcluded = picomatch(exclude.length > 0 ? exclude : ['!**'], { dot: true });
  async function walk(dir: string): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      // NFC so paths match link targets typed in notes, whatever the file system stores.
      const rel = relative(vaultDir, full).normalize('NFC');
      if (entry.isDirectory()) {
        if (!isExcluded(`${rel}/`)) await walk(full);
      } else if (entry.isFile() && !isExcluded(rel)) {
        await visit(rel, full);
      }
    }
  }
  await walk(vaultDir);
}

/** Reads every markdown note of the vault. */
export async function scanVaultFiles(vaultDir: string, exclude: string[]): Promise<SourceFile[]> {
  const files: SourceFile[] = [];
  await walkVault(vaultDir, exclude, async (relativePath, absolutePath) => {
    if (!relativePath.endsWith('.md')) return;
    const [raw, info] = await Promise.all([readFile(absolutePath, 'utf8'), stat(absolutePath)]);
    files.push({ relativePath, raw, mtimeMs: info.mtimeMs });
  });
  return files;
}

/** Every non-markdown file of the vault (images, PDFs...), so embeds can be resolved by name. */
export async function scanAttachments(vaultDir: string, exclude: string[]): Promise<string[]> {
  const found: string[] = [];
  await walkVault(vaultDir, exclude, (relativePath) => {
    if (!relativePath.endsWith('.md')) found.push(relativePath);
  });
  return found.sort();
}
