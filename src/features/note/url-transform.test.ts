import { describe, expect, it } from 'vitest';
import { noteUrlTransform } from './url-transform';

describe('noteUrlTransform', () => {
  it('keeps web, mail, relative and Obsidian links', () => {
    for (const url of ['https://example.com', 'mailto:a@b.c', '/notes/K/CQRS', '#usage', 'obsidian://open?vault=v&file=x']) {
      expect(noteUrlTransform(url)).toBe(url);
    }
  });

  it('drops script and data URLs', () => {
    expect(noteUrlTransform('javascript:alert(1)')).toBe('');
    expect(noteUrlTransform('data:text/html,<script>')).toBe('');
    expect(noteUrlTransform('JAVASCRIPT:alert(1)')).toBe('');
  });
});
