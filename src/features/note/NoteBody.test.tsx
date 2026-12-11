import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NoteBody } from './NoteBody';

const render = (markdown: string, strictLineBreaks = false) => renderToStaticMarkup(<NoteBody markdown={markdown} strictLineBreaks={strictLineBreaks} />);

describe('NoteBody', () => {
  it('keeps single line breaks like Obsidian, unless strict line breaks are on', () => {
    expect(render('one\ntwo')).toContain('one<br/>');
    expect(render('one\ntwo', true)).not.toContain('<br');
  });

  it('gives headings the ids that heading links point to', () => {
    expect(render('## Mes angles morts')).toContain('<h2 id="mes-angles-morts">');
  });

  it('never renders raw HTML', () => {
    expect(render('<script>alert(1)</script>')).not.toContain('<script');
  });
});
