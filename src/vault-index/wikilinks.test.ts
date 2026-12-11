import { describe, expect, it } from 'vitest';
import { extractWikilinks } from './wikilinks';

describe('wikilink syntax', () => {
  it('a plain link', () => {
    expect(extractWikilinks('see [[CQRS]]')).toEqual([
      { target: 'CQRS', alias: null, heading: null, embed: false },
    ]);
  });

  it('a link with a heading and an alias', () => {
    expect(extractWikilinks('[[Domain-Driven Design#Context|DDD]]')).toEqual([
      { target: 'Domain-Driven Design', alias: 'DDD', heading: 'Context', embed: false },
    ]);
  });

  it('the escaped pipe used inside markdown tables', () => {
    expect(extractWikilinks('| [[Domain-Driven Design\\|DDD]] |')[0]).toMatchObject({
      target: 'Domain-Driven Design',
      alias: 'DDD',
    });
  });

  it('an embed is flagged as one', () => {
    expect(extractWikilinks('![[diagram.png]]')[0]).toMatchObject({ target: 'diagram.png', embed: true });
  });

  it('nothing inside fenced or inline code is a link', () => {
    const md = 'text `[[Not a link]]`\n```\n[[Not a link either]]\n```\n[[Real]]';
    expect(extractWikilinks(md).map((l) => l.target)).toEqual(['Real']);
  });

  it('a link to a heading of the same note is no link to another note', () => {
    expect(extractWikilinks('[[#Benefits]]')).toEqual([]);
  });
});
