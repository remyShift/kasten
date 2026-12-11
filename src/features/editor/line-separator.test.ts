import { describe, expect, it } from 'vitest';
import { lineSeparatorOf } from './line-separator';

describe('lineSeparatorOf', () => {
  it("keeps the note's own line breaks", () => {
    expect(lineSeparatorOf('a\r\nb\r\n')).toBe('\r\n');
    expect(lineSeparatorOf('a\nb')).toBe('\n');
    expect(lineSeparatorOf('one line')).toBe('\n');
  });
});
