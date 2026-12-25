import { describe, expect, it } from 'vitest';
import { parseProperties, readProperties, splitNote } from './frontmatter';

describe('readProperties', () => {
  it('reads text, numbers, booleans and lists as written', () => {
    const raw = '---\nstatus: In progress\nsize: 3\ndone: false\ntags:\n  - a\n  - b\n---\nBody';
    expect(readProperties(raw)).toEqual({ status: 'In progress', size: 3, done: false, tags: ['a', 'b'] });
  });

  it('keeps a date as the day Obsidian shows, not a timestamp', () => {
    expect(readProperties('---\ndue: 2026-12-24\nstart: 2026-12-01T09:30\n---\n')).toEqual({
      due: '2026-12-24',
      start: '2026-12-01T09:30',
    });
  });

  it('keeps the time of a full timestamp, as written when it has no zone', () => {
    expect(readProperties('---\nmet: 2026-12-12 10:00:00\n---\n')).toEqual({ met: '2026-12-12T10:00:00' });
  });

  it('tells a note without frontmatter from one whose frontmatter it cannot read', () => {
    expect(parseProperties('Just a body')).toEqual({});
    expect(parseProperties('---\ntitle: Offer: frontend\n---\n')).toBeNull();
    expect(parseProperties('---\njust some text\n---\n')).toBeNull();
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

describe('splitNote', () => {
  const BROKEN = '---\ntitle: Offer: frontend\n---\nApply before Friday.';

  it('splits a note into its frontmatter and its body', () => {
    expect(splitNote('---\nstatus: Done\n---\nBody')).toEqual({ frontmatter: { status: 'Done' }, body: 'Body' });
    expect(splitNote('Just a body')).toEqual({ frontmatter: {}, body: 'Just a body' });
  });

  it('leaves out frontmatter that is not valid YAML, and keeps the body after it', () => {
    expect(splitNote(BROKEN)).toEqual({ frontmatter: null, body: 'Apply before Friday.' });
    expect(splitNote('---  \r\ntags: [unclosed\r\n---\r\nBody')).toEqual({ frontmatter: null, body: 'Body' });
  });

  it('cannot read a frontmatter holding a line that only starts with ---, which could be its end', () => {
    expect(splitNote('---\ntitle: x\n---draft\nstatus: Done\n---\nBody')).toEqual({ frontmatter: null, body: 'Body' });
    expect(splitNote('---\ntitle: x\n---  \nBody')).toEqual({ frontmatter: { title: 'x' }, body: 'Body' });
  });

  it('cannot read frontmatter that is a lone value or a list rather than properties', () => {
    expect(splitNote('---\njust some text\n---\nBody')).toEqual({ frontmatter: null, body: 'Body' });
    expect(splitNote('---\n- a\n- b\n---\nBody')).toEqual({ frontmatter: null, body: 'Body' });
  });

  it('reads no frontmatter from a first line that only starts with ---, or from a block never closed, as Obsidian does', () => {
    expect(splitNote('--- Draft ---\nBody')).toEqual({ frontmatter: {}, body: '--- Draft ---\nBody' });
    expect(splitNote('---\ntitle: a: b\nBody')).toEqual({ frontmatter: {}, body: '---\ntitle: a: b\nBody' });
    expect(splitNote('---\nA note opened by a rule.\nMore prose.\n')).toEqual({
      frontmatter: {},
      body: '---\nA note opened by a rule.\nMore prose.\n',
    });
  });

  it('never runs the code of a `---js` block, nor reads any language but YAML', () => {
    const scope = globalThis as { frontmatterRan?: boolean };
    const script = '---js\n{ title: (globalThis.frontmatterRan = true, "run") }\n---\nBody';
    expect(splitNote(script)).toEqual({ frontmatter: {}, body: script });
    expect(scope.frontmatterRan).toBeUndefined();
    expect(splitNote('---json\n{ "title": "x" }\n---\nBody').frontmatter).toEqual({});
  });

  it('reads a note that starts with a byte order mark like any other', () => {
    expect(splitNote('\uFEFF---\ntitle: x\n---\nBody')).toEqual({ frontmatter: { title: 'x' }, body: 'Body' });
    expect(splitNote('\uFEFFJust a body')).toEqual({ frontmatter: {}, body: 'Just a body' });
  });

  it('reads a note the same way every time', () => {
    expect(splitNote(BROKEN)).toEqual(splitNote(BROKEN));
  });
});

describe('the YAML of a frontmatter', () => {
  const valueOf = (yaml: string) => readProperties(`---\nvalue: ${yaml}\n---\n`).value;

  it.each([
    ['2026-12-16', '2026-12-16'],
    ['2026-12-16 10:30:00', '2026-12-16T10:30:00'],
    ['2026-12-16T10:30:00+02:00', '2026-12-16T08:30:00'],
    ['2026-12-16T10:30', '2026-12-16T10:30'],
    ['2026-2-3', '2026-2-3'],
    ['2026-02-30', '2026-03-02'],
    ['"2026-02-30"', '2026-02-30'],
  ])('reads the date %s as %s', (yaml, date) => {
    expect(valueOf(yaml)).toBe(date);
  });

  it.each([
    ['12:30', 750],
    ['08:30', '08:30'],
    ['1:02:03', 3723],
    ['-1:30', -90],
    ['1:30.5', 90.5],
    ['12:60', '12:60'],
    ['"12:30"', '12:30'],
  ])('reads %s in base 60 when it can be, as YAML 1.1 does: %s', (yaml, value) => {
    expect(valueOf(yaml)).toBe(value);
  });

  it.each([
    ['017', 15],
    ['018', '018'],
    ['0o17', '0o17'],
    ['0x1F', 31],
    ['-0b101', -5],
    ['1_000', 1000],
    ['1_000_', '1_000_'],
    ['+5', 5],
    ['007.5', '007.5'],
    ['1.50', 1.5],
    ['-.5', '-.5'],
    ['1e3', 1000],
    ['-.INF', -Infinity],
    ['.nan', NaN],
    ['1,000', '1,000'],
  ])('reads the number %s as YAML 1.1 does: %s', (yaml, value) => {
    expect(valueOf(yaml)).toBe(value);
  });

  it('takes only true and false for a checkbox, not the other words of YAML 1.1', () => {
    expect(valueOf('[true, False, yes, no, on, off, y, n]')).toEqual([true, false, 'yes', 'no', 'on', 'off', 'y', 'n']);
  });

  it('cannot read a frontmatter that names a property twice', () => {
    expect(splitNote('---\nstatus: Todo\nstatus: Done\n---\nBody')).toEqual({ frontmatter: null, body: 'Body' });
  });

  it.each([
    'title: a: b',
    'title: "unclosed',
    'title: [unclosed',
    '  a: 1\n b: 2',
    'title: *nowhere',
    'tags:\n\t- a\n\t- b',
  ])('cannot read YAML that is not valid: %j', (yaml) => {
    expect(parseProperties(`---\n${yaml}\n---\n`)).toBeNull();
  });

  it.each([
    '---\n---\nBody',
    '---\n\n---\nBody',
    '---\n# a comment\n---\nBody',
    '---\r\n \r\n---\r\nBody',
    '---\n~\n---\nBody',
  ])('reads no property from an empty block: %j', (raw) => {
    expect(splitNote(raw)).toEqual({ frontmatter: {}, body: 'Body' });
  });

  it.each(['12', '2026-12-16', '"text"', '[a, b]', '- a: 1'])('cannot read %s alone as properties', (yaml) => {
    expect(parseProperties(`---\n${yaml}\n---\n`)).toBeNull();
  });

  it('reads a template whose variables are not filled in yet', () => {
    expect(Object.keys(splitNote('---\ntitle: {{title}}\ndate: {{date}}\n---\n').frontmatter ?? {})).toEqual([
      'title',
      'date',
    ]);
  });

  it('reads blocks of text, quoted text over several lines and lists written inline', () => {
    const raw =
      '---\nkept: |\n  one\n  two\nfolded: >-\n  one\n  two\nquoted: "one\n  two"\ninline: [a, \'b\',\n]\n---\n';
    expect(readProperties(raw)).toEqual({
      kept: 'one\ntwo\n',
      folded: 'one two',
      quoted: 'one two',
      inline: ['a', 'b'],
    });
  });

  it('follows anchors, aliases and merged keys', () => {
    const { frontmatter } = splitNote('---\nbase: &base { a: 1, b: 2 }\nown:\n  <<: *base\n  b: 3\nsame: *base\n---\n');
    expect(frontmatter).toEqual({ base: { a: 1, b: 2 }, own: { a: 1, b: 3 }, same: { a: 1, b: 2 } });
  });

  it('cannot read a frontmatter where a value holds itself, which no property can show', () => {
    const inItsList = '---\nstatus: To do\na: &a [*a]\n---\nBody';
    const inItsFields = '---\na: &a\n  b: *a\n---\nBody';
    const furtherDown = '---\na: &a\n  - b: [x, *a]\n---\nBody';
    for (const raw of [inItsList, inItsFields, furtherDown]) {
      expect(splitNote(raw)).toEqual({ frontmatter: null, body: 'Body' });
      expect(parseProperties(raw)).toBeNull();
      expect(readProperties(raw)).toEqual({});
    }
  });

  it('reads a value used several times, which does not hold itself', () => {
    expect(readProperties('---\na: &a [x]\nb: [*a, *a]\n---\n')).toEqual({ a: ['x'], b: [['x'], ['x']] });
  });

  it('never runs the code a YAML tag holds', () => {
    expect(parseProperties('---\nvalue: !!js/function "function () { return 1 }"\n---\n')).toBeNull();
  });
});
