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

  it('cannot read a frontmatter holding a line that only starts with ---, which gray-matter would take as its end', () => {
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

  it('never runs the code of a `---js` block, which gray-matter would, nor reads any language but YAML', () => {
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

  it('reads a note the same way every time (gray-matter, called without options, caches a failed read as the whole note)', () => {
    expect(splitNote(BROKEN)).toEqual(splitNote(BROKEN));
  });
});
