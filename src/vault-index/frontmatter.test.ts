import { describe, expect, it } from 'vitest';
import { parseProperties, readProperties } from './frontmatter';

describe('readProperties', () => {
  it('reads text, numbers, booleans and lists as written', () => {
    const raw = '---\nstatus: In progress\nsize: 3\ndone: false\ntags:\n  - a\n  - b\n---\nBody';
    expect(readProperties(raw)).toEqual({ status: 'In progress', size: 3, done: false, tags: ['a', 'b'] });
  });

  it('keeps a date as the day Obsidian shows, not a timestamp', () => {
    expect(readProperties('---\ndue: 2026-12-24\nstart: 2026-12-01T09:30\n---\n')).toEqual({ due: '2026-12-24', start: '2026-12-01T09:30' });
  });

  it('keeps the time of a full timestamp, as written when it has no zone', () => {
    expect(readProperties('---\nmet: 2026-12-12 10:00:00\n---\n')).toEqual({ met: '2026-12-12T10:00:00' });
  });

  it('tells a note without frontmatter from one whose frontmatter it cannot read', () => {
    expect(parseProperties('Just a body')).toEqual({});
    expect(parseProperties('---\ntitle: Offer: frontend\n---\n')).toBeNull();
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
