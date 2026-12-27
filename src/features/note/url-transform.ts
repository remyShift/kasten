import { defaultUrlTransform } from 'react-markdown';

export function noteUrlTransform(url: string): string {
  return /^obsidian:\/\//i.test(url) ? url : defaultUrlTransform(url);
}
