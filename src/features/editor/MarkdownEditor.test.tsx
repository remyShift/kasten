// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { EditorView } from '@codemirror/view';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import MarkdownEditor from './MarkdownEditor';

// CodeMirror asks the browser how it breaks a line, which jsdom does not know.
beforeAll(() => void Object.assign(document, { execCommand: () => false }));
afterEach(cleanup);

const LABEL = 'The text';
/** A colour nothing else has, given to the token a test looks for. */
const INK = 'rgb(1, 2, 3)';

function shown(value: string) {
  const reported: string[] = [];
  const editorOf = (text: string) => (
    <MarkdownEditor
      value={text}
      label={LABEL}
      lineSeparator={'\n'}
      readOnly={false}
      onChange={(typed) => reported.push(typed)}
    />
  );
  const { rerender } = render(editorOf(value));
  const view = EditorView.findFromDOM(screen.getByRole('textbox', { name: LABEL }));
  if (!view) throw new Error('No editor');
  const type = (insert: string) => {
    const at = view.state.selection.main.head;
    view.dispatch({ changes: { from: at, insert }, selection: { anchor: at + insert.length } });
  };
  return {
    type,
    reported,
    give: (text: string) => rerender(editorOf(text)),
    text: () => view.state.sliceDoc(),
    cursor: () => view.state.selection.main.head,
  };
}

describe('the editor of a text', () => {
  it('keeps what is typed when the page gives back a text it has already moved past', () => {
    const editor = shown('');
    editor.type('a');
    editor.type('b');
    editor.give('a');
    expect(editor.text()).toBe('ab');
    expect(editor.cursor()).toBe(2);
    editor.type('c');
    editor.give('ab');
    editor.give('abc');
    expect(editor.text()).toBe('abc');
    expect(editor.reported).toEqual(['a', 'ab', 'abc']);
  });

  it('takes a text that comes from elsewhere, even one that was typed before', () => {
    const editor = shown('');
    editor.type('a');
    editor.give('a');
    editor.type('b');
    editor.give('ab');
    editor.give('a');
    expect(editor.text()).toBe('a');
    editor.give('Reloaded');
    expect(editor.text()).toBe('Reloaded');
    expect(editor.reported).toEqual(['a', 'ab']);
  });

  it.each([
    { what: 'a title', text: '# Title', part: 'Title', token: 'accent-text' },
    { what: 'a link', text: 'See [there](https://example.org)', part: 'there', token: 'drawer-2' },
    { what: 'code', text: 'Run `ls`', part: 'ls', token: 'stamp' },
    { what: 'a checkbox', text: '- [ ] Buy milk', part: '[ ]', token: 'drawer-3' },
    { what: 'the sign of a title', text: '# Title', part: '#', token: 'muted' },
  ])('draws $what in the ink of the cabinet', ({ text, part, token }) => {
    document.body.style.setProperty(`--color-${token}`, INK);
    shown(text);
    expect(getComputedStyle(screen.getByText(part)).color).toBe(INK);
    document.body.removeAttribute('style');
  });
});
