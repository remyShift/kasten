import { defaultUrlTransform } from 'react-markdown';

/** The safe default (web, mail, relative URLs), plus links that open a note in Obsidian. */
export function noteUrlTransform(url: string): string {
  return /^obsidian:\/\//i.test(url) ? url : defaultUrlTransform(url);
}
