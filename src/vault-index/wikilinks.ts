export interface WikiLink {
  target: string;
  alias: string | null;
  heading: string | null;
  embed: boolean;
}

const FENCE = /^(```|~~~)/;
const LINK = /(!?)\[\[([^\]\n]+?)\]\]/g;

function splitOnce(value: string, separator: string): [string, string | null] {
  const i = value.indexOf(separator);
  return i === -1 ? [value, null] : [value.slice(0, i), value.slice(i + 1)];
}

export function extractWikilinks(markdown: string): WikiLink[] {
  const links: WikiLink[] = [];
  let inFence = false;
  for (const line of markdown.split('\n')) {
    if (FENCE.test(line.trim())) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const visible = line.replace(/`[^`]*`/g, '');
    for (const match of visible.matchAll(LINK)) {
      const inner = (match[2] ?? '').replace(/\\\|/g, '|');
      const [pathPart, alias] = splitOnce(inner, '|');
      const [target, heading] = splitOnce(pathPart, '#');
      if (!target.trim()) continue;
      links.push({
        target: target.trim(),
        alias: alias?.trim() ?? null,
        heading: heading?.trim() ?? null,
        embed: match[1] === '!',
      });
    }
  }
  return links;
}
