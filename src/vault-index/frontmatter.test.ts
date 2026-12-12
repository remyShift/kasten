import { describe, expect, it } from 'vitest';
import { readProperties } from './frontmatter';

describe('readProperties', () => {
  it('reads text, numbers, booleans and lists as written', () => {
    const raw = '---\nstatus: In progress\nsize: 3\ndone: false\ntags:\n  - a\n  - b\n---\nBody';
    expect(readProperties(raw)).toEqual({ status: 'In progress', size: 3, done: false, tags: ['a', 'b'] });
  });

  it('keeps a date as the day Obsidian shows, not a timestamp', () => {
    expect(readProperties('---\ndue: 2026-12-24\nstart: 2026-12-01T09:30\n---\n')).toEqual({ due: '2026-12-24', start: '2026-12-01T09:30' });
  });

  it('keeps a wikilink value as its text', () => {
    expect(readProperties('---\nparent: "[[Ship v1]]"\n---\n')).toEqual({ parent: '[[Ship v1]]' });
  });

  it('gives no properties to a note without frontmatter, or with frontmatter it cannot read', () => {
    expect(readProperties('Just a body')).toEqual({});
    expect(readProperties('---\nstatus: [unclosed\n---\nBody')).toEqual({});
  });

  it('drops an empty value rather than inventing one', () => {
    expect(readProperties('---\nowner:\nstatus: Todo\n---\n')).toEqual({ status: 'Todo' });
  });
});
