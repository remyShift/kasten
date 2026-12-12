import { describe, expect, it } from 'vitest';
import { drawerColor, positionColor } from './drawer-colors';

describe('positionColor', () => {
  it('colours an item after its place in the list, starting over past the last colour', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    expect(positionColor(items, 'a')).toBe('var(--color-drawer-1)');
    expect(positionColor(items, 'b')).toBe('var(--color-drawer-2)');
    expect(positionColor(items, 'h')).toBe('var(--color-drawer-1)');
  });

  it('gives the line colour to an item the list does not hold', () => {
    expect(positionColor(['a'], 'z')).toBe('var(--color-line)');
    expect(drawerColor(['a'], null)).toBe('var(--color-line)');
  });
});
