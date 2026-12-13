import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import type { DataviewBlocks } from './DataviewQuery';
import { NoteBody } from './NoteBody';
import { wikilinksToMarkdown } from './wikilink-markdown';

const DATAVIEW: DataviewBlocks = { text: fr.note.dataview, jsKeyword: 'dataviewjs' };

const render = (markdown: string, strictLineBreaks = false, dataview: Partial<DataviewBlocks> = {}) =>
  renderToStaticMarkup(
    <NoteBody
      markdown={markdown}
      strictLineBreaks={strictLineBreaks}
      missingLinkTitle={fr.note.missingLink}
      dataview={{ ...DATAVIEW, ...dataview }}
    />,
  );
const fence = (language: string, query: string) => ['```' + language, query, '```'].join('\n');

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

  it('keeps web, mail, relative, heading and Obsidian links', () => {
    for (const url of [
      'https://example.com',
      'mailto:a@b.c',
      '/notes/K/CQRS',
      '#usage',
      'obsidian://open?vault=v&amp;file=x',
    ]) {
      expect(render(`[x](${url.replace('&amp;', '&')})`)).toContain(`href="${url}"`);
    }
  });

  it('drops the target of script and data links, whatever their case', () => {
    for (const url of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,hi']) {
      const html = render(`[x](${url})`);
      expect(html).toContain('>x</a>');
      expect(html.toLowerCase()).not.toContain('javascript');
      expect(html).not.toContain('data:');
    }
  });

  it('opens web and Obsidian links in a new tab, and links inside the app in the same tab', () => {
    expect(render('[x](https://example.com)')).toContain('target="_blank" rel="noreferrer"');
    expect(render('[x](obsidian://open?file=x)')).toContain('target="_blank"');
    expect(render('[x](/notes/K/CQRS)')).not.toContain('target=');
  });

  it('shows a wikilink to a missing note as a mark that says so, not as a link', () => {
    const markdown = wikilinksToMarkdown('See [[Ghost]].', { resolveNote: () => null, resolveAttachment: () => null });
    const html = render(markdown);
    expect(html).not.toContain('<a');
    expect(html).toContain(`title="${fr.note.missingLink.replace(/'/g, '&#x27;')}">Ghost</span>`);
    expect(html).toMatch(/<span class="[^"]+" title="[^"]+">Ghost<\/span>/);
  });

  it('shows a Dataview block as a card that says Obsidian computes it, with its query folded', () => {
    for (const language of ['dataview', 'dataviewjs']) {
      const html = render(fence(language, 'LIST FROM "Projets"'), false, { obsidianHref: 'obsidian://open?file=x' });
      expect(html).not.toContain(`language-${language}`);
      expect(html).toContain(`aria-label="${fr.note.dataview.label}"`);
      expect(html).toContain('<code>LIST FROM &quot;Projets&quot;</code>');
      expect(html).toContain('href="obsidian://open?file=x"');
    }
  });

  it("follows the vault's DataviewJS keyword, and leaves the default one as code once it is changed", () => {
    const html = render(fence('djs', 'dv.list([1])') + '\n\n' + fence('dataviewjs', 'dv.list([2])'), false, {
      jsKeyword: 'djs',
    });
    expect(html).toContain('<code>dv.list([1])</code>');
    expect(html).toContain('<code class="language-dataviewjs">dv.list([2])\n</code>');
  });

  it('keeps any other code block as code', () => {
    const html = render(['```js', 'const a = 1;', '```', '', '```', 'plain', '```'].join('\n'));
    expect(html).toContain('<pre><code class="language-js">const a = 1;\n</code></pre>');
    expect(html).toContain('<pre><code>plain\n</code></pre>');
    expect(html).not.toContain(fr.note.dataview.label);
  });
});

describe('NoteBody with vault images only', () => {
  const answer = (markdown: string) =>
    renderToStaticMarkup(
      <NoteBody
        markdown={markdown}
        strictLineBreaks={false}
        missingLinkTitle={fr.note.missingLink}
        dataview={DATAVIEW}
        imagesFromVaultOnly
      />,
    );

  it('shows the alt text instead of an image from anywhere else, so loading it cannot leak anything', () => {
    for (const src of [
      'https://attacker.example/?d=secret',
      '//attacker.example/x.png',
      'http://127.0.0.1:9/x.png',
      '/notes/x',
    ]) {
      const html = answer(`![leaked](${src})`);
      expect(html).not.toContain('<img');
      expect(html).not.toContain('attacker');
      expect(html).toContain('leaked');
    }
  });

  it('still shows the vault attachments the app serves', () => {
    expect(answer('![d](</api/vault-file?path=Images%2Fdiagram.png>)')).toContain(
      '<img src="/api/vault-file?path=Images%2Fdiagram.png"',
    );
  });

  it('leaves remote images of notes alone by default', () => {
    expect(render('![r](https://example.com/r.png)')).toContain('<img src="https://example.com/r.png"');
  });

  it('names each checkbox after its item, read-only outside a note page', () => {
    const inputs = render('- [ ] buy milk\n- [x] call Sam\n').match(/<input[^>]*>/g);
    expect(inputs).toHaveLength(2);
    expect(inputs?.[0]).toContain('aria-label="buy milk"');
    expect(inputs?.[1]).toMatch(/checked=""[^>]*aria-label="call Sam"|aria-label="call Sam"[^>]*checked=""/);
    expect(inputs?.every((input) => input.includes('disabled=""'))).toBe(true);
  });

  it("wraps a task's own text, so a done one can be struck through without its nested tasks", () => {
    expect(render('- [x] call Sam\n\t- [ ] ask about Friday\n')).toMatch(
      /<span class="task-text"> call Sam\n<\/span><ul class="contains-task-list">/,
    );
  });
});
