import picomatch from 'picomatch';
import { readdir, readFile, stat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import type { SourceFile } from './graph-builder';

/**
 * Visits every visible file of the vault. Hidden folders and files (.obsidian, .git, .trash...)
 * are always skipped, and so are symbolic links, which could point outside the vault.
 */
async function walkVault(
  vaultDir: string,
  exclude: string[],
  visit: (relativePath: string, absolutePath: string) => Promise<void> | void,
  visitExcluded?: (relativePath: string) => void,
) {
  const isExcluded = picomatch(exclude.length > 0 ? exclude : ['!**'], { dot: true });
  async function walk(dir: string, excluded: boolean): Promise<void> {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = join(dir, entry.name);
      // NFC so paths match link targets typed in notes, whatever the file system stores.
      const rel = relative(vaultDir, full).normalize('NFC');
      if (entry.isDirectory()) {
        const hidden = excluded || isExcluded(`${rel}/`);
        // An excluded folder is only entered when someone asks what it holds.
        if (!hidden || visitExcluded) await walk(full, hidden);
      } else if (entry.isFile()) {
        if (excluded || isExcluded(rel)) visitExcluded?.(rel);
        else await visit(rel, full);
      }
    }
  }
  await walk(vaultDir, false);
}

/**
 * When a note was created, as the file system can tell (ADR 0026): its birth time, unless that is
 * later than its last modification, which happens to a copy that kept its dates (sync, `rsync -a`,
 * an archive) on a system that gives every copy a new birth time. A file system that keeps no birth
 * time reports 0: the last modification is then the best guess left.
 */
export function creationTimeMs({ birthtimeMs, mtimeMs }: { birthtimeMs: number; mtimeMs: number }): number {
  return birthtimeMs > 0 ? Math.min(birthtimeMs, mtimeMs) : mtimeMs;
}

/** Reads every markdown note of the vault. */
export async function scanVaultFiles(vaultDir: string, exclude: string[]): Promise<SourceFile[]> {
  const files: SourceFile[] = [];
  await walkVault(vaultDir, exclude, async (relativePath, absolutePath) => {
    if (!relativePath.endsWith('.md')) return;
    const [raw, info] = await Promise.all([readFile(absolutePath, 'utf8'), stat(absolutePath)]);
    files.push({ relativePath, raw, mtimeMs: info.mtimeMs, birthtimeMs: creationTimeMs(info) });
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

/** The markdown notes the settings exclude (templates...): they exist, though the index leaves them out. */
export async function scanExcludedNotes(vaultDir: string, exclude: string[]): Promise<string[]> {
  if (exclude.length === 0) return [];
  const found: string[] = [];
  await walkVault(
    vaultDir,
    exclude,
    () => {},
    (relativePath) => {
      if (relativePath.endsWith('.md')) found.push(relativePath);
    },
  );
  return found.sort();
}
