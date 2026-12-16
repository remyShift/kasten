/** Obsidian identifies a vault by the name of its folder. */
export function obsidianOpenUri(vaultName: string, notePath: string): string {
  const vault = encodeURIComponent(vaultName);
  const file = encodeURIComponent(notePath.replace(/\.md$/, ''));
  return `obsidian://open?vault=${vault}&file=${file}`;
}
