import { describe, expect, it } from 'vitest';
import { columnColorEntries, columnColorsOf, unreadColorItems } from './column-colors';

describe('column colours in the project note', () => {
  it('reads each "Status: colour" item of a list, by status', () => {
    expect(columnColorsOf(['To do: blue', 'Done: green'])).toEqual({ 'To do': 'blue', Done: 'green' });
  });

  it('splits at the last colon, so a status may hold one', () => {
    expect(columnColorsOf(['Phase 1: design: teal'])).toEqual({ 'Phase 1: design': 'teal' });
  });

  it('leaves out an item with no colour of the palette, an item that is not a text, and anything not a list', () => {
    expect(columnColorsOf(['To do: pink', 'Doing', ': blue', 3, ['Done: red'], 'Done: red'])).toEqual({ Done: 'red' });
    expect(columnColorsOf('To do: blue')).toEqual({});
    expect(columnColorsOf(undefined)).toEqual({});
  });

  it('reads a colour whatever its case and spacing, the status trimmed', () => {
    expect(columnColorsOf(['  To do :  Blue '])).toEqual({ 'To do': 'blue' });
  });

  it('keeps a status as written, as the columns are: a decomposed name finds its colour again', () => {
    const decomposed = 'Termine\u0301';
    const colors = columnColorsOf(columnColorEntries([decomposed], { [decomposed]: 'green' }));
    expect(Object.hasOwn(colors, decomposed)).toBe(true);
  });

  it('keeps a status named like an object property as a status', () => {
    expect(Object.hasOwn(columnColorsOf(['constructor: grey']), 'constructor')).toBe(true);
  });

  it('writes the picked colours in column order, a column without one left out', () => {
    expect(columnColorEntries(['To do', 'Doing', 'Done'], { Done: 'green', 'To do': 'blue' })).toEqual([
      'To do: blue',
      'Done: green',
    ]);
  });

  it('gives the items it cannot read as written, a value that is not a list as one item, nothing for none', () => {
    expect(unreadColorItems(['Done: green', 'Lost: pink', 3, ['x']])).toEqual(['Lost: pink', 3, ['x']]);
    expect(unreadColorItems('blue')).toEqual(['blue']);
    expect(unreadColorItems(null)).toEqual([]);
  });
});
