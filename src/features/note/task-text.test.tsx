import Markdown from 'react-markdown';
import { renderToStaticMarkup } from 'react-dom/server';
import remarkGfm from 'remark-gfm';
import { describe, expect, it } from 'vitest';
import { taskText } from './task-text';

const render = (markdown: string) =>
  renderToStaticMarkup(
    <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[taskText]}>
      {markdown}
    </Markdown>,
  );

/** The text of each task's own wrapper, in document order. */
const wrapped = (html: string) =>
  [...html.matchAll(/<span class="task-text">([\s\S]*?)<\/span>(?=<ul|<ol|<\/li|<\/p)/g)].map(([, text]) => text);

describe('taskText', () => {
  it("wraps a task's own text, leaving its box and its nested tasks outside", () => {
    const html = render('- [x] parent\n\t- [ ] child\n');
    expect(html).toMatch(/<li class="task-list-item"><input [^>]*\/><span class="task-text">/);
    expect(wrapped(html)).toEqual([' parent\n', ' child']);
    expect(html).toMatch(/<\/span><ul class="contains-task-list">/);
  });

  it('keeps links and emphasis inside the wrapper', () => {
    expect(wrapped(render('- [ ] read *the* [book](https://example.com)\n'))).toEqual([
      ' read <em>the</em> <a href="https://example.com">book</a>',
    ]);
  });

  it('wraps the text inside the paragraph of a loose list', () => {
    expect(render('- [ ] first\n\n- [x] second\n')).toMatch(
      /<p><input [^>]*checked=""[^>]*\/><span class="task-text"> second<\/span><\/p>/,
    );
  });

  it('leaves a list item without a box alone', () => {
    expect(render('- plain\n- [ ] task\n')).toContain('<li>plain</li>');
  });
});
