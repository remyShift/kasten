import { describe, expect, it } from 'vitest';
import { countWords, folderOf, titleOf } from './note-meta';

describe('titleOf and folderOf', () => {
  it('uses the file name as the title, like Obsidian', () => {
    expect(titleOf('Knowledge/Architecture/CQRS + Event Sourcing.md')).toBe('CQRS + Event Sourcing');
  });

  it('returns the parent folder, empty at the vault root', () => {
    expect(folderOf('Knowledge/Architecture/CQRS.md')).toBe('Knowledge/Architecture');
    expect(folderOf('Index.md')).toBe('');
  });
});

describe('countWords', () => {
  it('counts words, contractions included', () => {
    expect(countWords("It's the writer's job, isn't it?")).toBe(6);
  });

  it('skips code blocks and keeps the displayed text of links', () => {
    expect(countWords('see [[Domain-Driven Design|DDD]]\n```ts\nconst a = 1\n```')).toBe(2);
  });
});
