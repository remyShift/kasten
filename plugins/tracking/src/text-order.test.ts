import { describe, expect, it } from 'vitest';
import { compareText } from './text-order';

describe('the order of titles and values', () => {
  it('is the same on the server and in the browser: one collation, case and accents set aside', () => {
    expect(['Zeta', 'Ärende', 'apple', 'Banana'].toSorted(compareText)).toEqual(['apple', 'Ärende', 'Banana', 'Zeta']);
    expect(compareText('acme', 'Acme')).toBe(0);
  });
});
