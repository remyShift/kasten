import { basename } from 'node:path';

/** Link that opens a note in Obsidian. Obsidian identifies a vault by its folder name. */
export function obsidianOpenUri(vaultDir: string, notePath: string): string {
  const vault = encodeURIComponent(basename(vaultDir));
  const file = encodeURIComponent(notePath.replace(/\.md$/, ''));
  return `obsidian://open?vault=${vault}&file=${file}`;
}
