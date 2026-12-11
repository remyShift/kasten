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

describe('NoteBody with vault images only', () => {
  const answer = (markdown: string) => renderToStaticMarkup(<NoteBody markdown={markdown} strictLineBreaks={false} imagesFromVaultOnly />);

  it('shows the alt text instead of an image from anywhere else, so loading it cannot leak anything', () => {
    for (const src of ['https://attacker.example/?d=secret', '//attacker.example/x.png', 'http://127.0.0.1:9/x.png', '/notes/x']) {
      const html = answer(`![leaked](${src})`);
      expect(html).not.toContain('<img');
      expect(html).not.toContain('attacker');
      expect(html).toContain('leaked');
    }
  });

  it('still shows the vault attachments the app serves', () => {
    expect(answer('![d](</api/vault-file?path=Images%2Fdiagram.png>)')).toContain('<img src="/api/vault-file?path=Images%2Fdiagram.png"');
  });

  it('leaves remote images of notes alone by default', () => {
    expect(render('![r](https://example.com/r.png)')).toContain('<img src="https://example.com/r.png"');
  });
});
