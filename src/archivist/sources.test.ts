import { describe, expect, it } from 'vitest';
import { answerSources } from './sources';

const note = (excerpt: string) => [{ path: 'K/Hexagonal.md', title: 'Hexagonal', excerpt }];
const snippet = (excerpt: string) => answerSources('', note(excerpt))[0].snippet;

describe('source snippets', () => {
  it('read as plain text: emphasis, code and heading marks are dropped', () => {
    expect(snippet('## Ports\nThe **domain** sits in the *centre*, `HTTP` is a __detail__.')).toBe('Ports The domain sits in the centre, HTTP is a detail.');
  });

  it('show links by their text', () => {
    expect(snippet('A formalisation of [[Hexagonal Architecture]], see [[Clean Code|Uncle Bob]] and [the book](https://example.com).')).toBe(
      'A formalisation of Hexagonal Architecture, see Uncle Bob and the book.',
    );
  });

  it('drop list, quote and table marks and embeds', () => {
    expect(snippet('- first\n* second\n1. third\n> quoted\n| a | b |\n![[diagram.png]] end')).toBe('first second third quoted a b end');
  });

  it('keep a cut snippet on one line, ending with an ellipsis', () => {
    const long = `**${'word '.repeat(80)}**`;
    const s = snippet(long);
    expect(s.endsWith('…')).toBe(true);
    expect(s).not.toContain('*');
    expect(s).not.toContain('\n');
  });
});
