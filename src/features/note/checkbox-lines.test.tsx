import Markdown from 'react-markdown';
import { renderToStaticMarkup } from 'react-dom/server';
import remarkGfm from 'remark-gfm';
import { describe, expect, it } from 'vitest';
import { tickLine, untickLine } from '@/authoring/checkboxes';
import { splitNote } from '@/vault-index/frontmatter';
import { checkboxLines } from './checkbox-lines';
import { wikilinksToMarkdown } from './wikilink-markdown';

const render = (markdown: string) =>
  renderToStaticMarkup(
    <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[checkboxLines]}>
      {markdown}
    </Markdown>,
  );

/** Each rendered box: the line it names and its label. */
const boxes = (html: string) =>
  [...html.matchAll(/<input[^>]*>/g)].map(([input]) => ({
    line: Number(/data-line="(\d+)"/.exec(input)?.[1]),
    label: /aria-label="([^"]*)"/.exec(input)?.[1],
  }));

/** The line of the file each rendered box changes when it is flipped, as it read before. */
function flippedLines(raw: string, html: string): string[] {
  const before = raw.split('\n');
  return [...html.matchAll(/<input[^>]*>/g)].map(([input]) => {
    const line = Number(/data-line="(\d+)"/.exec(input)?.[1]);
    const after = (/ checked=""/.test(input) ? untickLine(raw, line) : tickLine(raw, line)).split('\n');
    return before[after.findIndex((text, index) => text !== before[index])];
  });
}

describe('checkboxLines', () => {
  it('gives each box the line of its list item, nested and tab-indented ones included', () => {
    expect(
      boxes(render('# Todo\n- [ ] parent\n\t- [ ] child\n\t\t- [x] grandchild\n\ntext\n1. [ ] numbered\n')),
    ).toEqual([
      { line: 2, label: 'parent' },
      { line: 3, label: 'child' },
      { line: 4, label: 'grandchild' },
      { line: 7, label: 'numbered' },
    ]);
  });

  it('finds the box of a loose list, inside its paragraph', () => {
    expect(boxes(render('- [ ] first\n\n- [x] second\n'))).toEqual([
      { line: 1, label: 'first' },
      { line: 3, label: 'second' },
    ]);
  });

  it('names a box after its own text, links and emphasis included, not its nested items', () => {
    expect(boxes(render('- [ ] read *the* [book](https://example.com)\n  - [ ] chapter one\n'))[0]).toEqual({
      line: 1,
      label: 'read the book',
    });
  });

  it('leaves a list item without a box alone', () => {
    expect(render('- plain\n')).toBe('<ul>\n<li>plain</li>\n</ul>');
  });

  it('names lines that tick the same box in the file, after the frontmatter and the wikilink rewrite', () => {
    const raw =
      '---\ntags: [todo]\nnote: |\n  - [ ] not a box\n---\n# TODO\n\n- [ ] see [[CQRS|the pattern]]\n\t- [ ] nested\n\t\t- [x] deeper ![[pic.png]]\n```\n- [ ] in code\n```\n> - [ ] quoted\n';
    const markdown = wikilinksToMarkdown(splitNote(raw).body, {
      resolveNote: () => 'Knowledge/CQRS.md',
      resolveAttachment: () => null,
    });
    const rendered = render(markdown);
    expect(boxes(rendered).map((box) => box.label)).toEqual(['see the pattern', 'nested', 'deeper pic.png', 'quoted']);
    expect(flippedLines(raw, rendered)).toEqual([
      '- [ ] see [[CQRS|the pattern]]',
      '\t- [ ] nested',
      '\t\t- [x] deeper ![[pic.png]]',
      '> - [ ] quoted',
    ]);
  });
});
