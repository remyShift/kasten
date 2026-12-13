import { describe, expect, it } from 'vitest';
import { NotACheckboxError, tickLine, untickLine } from './checkboxes';

describe('tickLine and untickLine', () => {
  it('ticks and unticks a box, leaving the rest of the line as it was', () => {
    expect(tickLine('- [ ] buy milk\n', 1)).toBe('- [x] buy milk\n');
    expect(untickLine('- [x] buy milk\n', 1)).toBe('- [ ] buy milk\n');
    expect(untickLine('- [X] buy milk\n', 1)).toBe('- [ ] buy milk\n');
  });

  it('counts lines from the end of the frontmatter', () => {
    const raw = '---\ntags: [todo]\n---\n# TODO\n- [ ] one\n- [ ] two\n';
    expect(tickLine(raw, 3)).toBe('---\ntags: [todo]\n---\n# TODO\n- [ ] one\n- [x] two\n');
  });

  it('finds nested and tab-indented boxes, any list marker, inside quotes', () => {
    const raw = '- [ ] parent\n\t- [ ] child\n\t\t* [ ] grandchild\n1. [ ] numbered\n> - [ ] quoted\n';
    expect(tickLine(raw, 3).split('\n')[2]).toBe('\t\t* [x] grandchild');
    expect(tickLine(raw, 4).split('\n')[3]).toBe('1. [x] numbered');
    expect(tickLine(raw, 5).split('\n')[4]).toBe('> - [x] quoted');
  });

  it('keeps Windows and old Mac line breaks, counted as the markdown parser counts them', () => {
    expect(tickLine('---\r\na: 1\r\n---\r\n- [ ] a\r\n- [ ] b\r\n', 2)).toBe(
      '---\r\na: 1\r\n---\r\n- [ ] a\r\n- [x] b\r\n',
    );
    expect(tickLine('- [ ] a\r- [ ] b', 2)).toBe('- [ ] a\r- [x] b');
  });

  it('refuses a line that is not a box', () => {
    expect(() => tickLine('text\n', 1)).toThrow(NotACheckboxError);
    expect(() => tickLine('- [/] half\n', 1)).toThrow(NotACheckboxError);
    expect(() => tickLine('-[ ] no space\n', 1)).toThrow(NotACheckboxError);
    expect(() => tickLine('- [ ] a\n', 9)).toThrow(NotACheckboxError);
  });

  it('refuses a box already in the state asked for', () => {
    expect(() => tickLine('- [x] done\n', 1)).toThrow(NotACheckboxError);
    expect(() => untickLine('- [ ] open\n', 1)).toThrow(NotACheckboxError);
  });
});
