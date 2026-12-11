import { describe, expect, it } from 'vitest';
import { extractWikilinks } from './wikilinks';

describe('extractWikilinks', () => {
  it('finds a plain link', () => {
    expect(extractWikilinks('see [[CQRS]]')).toEqual([
      { target: 'CQRS', alias: null, heading: null, embed: false },
    ]);
  });

  it('splits alias and heading', () => {
    expect(extractWikilinks('[[Domain-Driven Design#Context|DDD]]')).toEqual([
      { target: 'Domain-Driven Design', alias: 'DDD', heading: 'Context', embed: false },
    ]);
  });

  it('accepts the escaped pipe used inside markdown tables', () => {
    expect(extractWikilinks('| [[Domain-Driven Design\\|DDD]] |')[0]).toMatchObject({
      target: 'Domain-Driven Design',
      alias: 'DDD',
    });
  });

  it('flags embeds', () => {
    expect(extractWikilinks('![[diagram.png]]')[0]).toMatchObject({ target: 'diagram.png', embed: true });
  });

  it('ignores fenced code and inline code', () => {
    const md = 'text `[[Not a link]]`\n```\n[[Not a link either]]\n```\n[[Real]]';
    expect(extractWikilinks(md).map((l) => l.target)).toEqual(['Real']);
  });

  it('ignores links to a heading of the same note', () => {
    expect(extractWikilinks('[[#Benefits]]')).toEqual([]);
  });
});
