import { describe, expect, it } from 'vitest';
import { answerSources } from './sources';

const note = (excerpt: string) => [{ path: 'K/Hexagonal.md', title: 'Hexagonal', excerpt }];
const snippet = (excerpt: string) => answerSources('', note(excerpt))[0]!.snippet;

describe('source snippets', () => {
  it('read as plain text: emphasis, code and heading marks are dropped', () => {
    expect(snippet('## Ports\nThe **domain** sits in the *centre*, `HTTP` is __a detail__.')).toBe(
      'Ports The domain sits in the centre, HTTP is a detail.',
    );
  });

  it('show links by their text', () => {
    expect(
      snippet(
        'A formalisation of [[Hexagonal Architecture]], see [[Clean Code|Uncle Bob]] and [the book](https://example.com).',
      ),
    ).toBe('A formalisation of Hexagonal Architecture, see Uncle Bob and the book.');
  });

  it('drop list, quote and table marks and embeds', () => {
    expect(snippet('- first\n* second\n1. third\n> quoted\n| a | b |\n![[diagram.png]] end')).toBe(
      'first second third quoted a b end',
    );
  });

  it('keep a cut snippet on one line, ending with an ellipsis', () => {
    const long = `**${'word '.repeat(80).trim()}**`;
    const s = snippet(long);
    expect(s.endsWith('…')).toBe(true);
    expect(s).not.toContain('*');
    expect(s).not.toContain('\n');
  });

  it.each([
    ['Pass `**kwargs` and `*ptr*` to `__init__`.', 'Pass **kwargs and *ptr* to __init__.'],
    ['snake_case, __init__.py and x__y__z stay whole', 'snake_case, __init__.py and x__y__z stay whole'],
    ['Python dunders: __init__, __repr__ and __eq__', 'Python dunders: __init__, __repr__ and __eq__'],
    ['A path in code: `C:\\_dir\\file`', 'A path in code: C:\\_dir\\file'],
    ['2 ** 3 and g(*args, **kwargs)', '2 ** 3 and g(*args, **kwargs)'],
    ['See [[#Part]] and [[Note#Part]].', 'See Part and Note.'],
    ['[wiki](https://en.wikipedia.org/wiki/Foo_(bar)) now', 'wiki now'],
    ['\\*not italic\\* and \\_this\\_', '*not italic* and _this_'],
    ['|:-:|---|\n---> next step', '---> next step'],
  ])('keeps code, identifiers and literal marks as written: %s', (markdown, expected) => {
    expect(snippet(markdown)).toBe(expected);
  });

  it('stays fast on a long line full of underscores', () => {
    const start = performance.now();
    snippet(' __a'.repeat(1000));
    snippet('self.__x = 1; '.repeat(300));
    expect(performance.now() - start).toBeLessThan(50);
  });
});
