import { describe, expect, it } from 'vitest';
import { statusColors } from './status-colors';

describe('statusColors', () => {
  it('colours each column as picked, else by its position, a column named like an object property included', () => {
    expect(statusColors(['Found', 'constructor', 'Rejected'], { Rejected: 'red' })).toEqual({
      Found: 'var(--color-drawer-1)',
      constructor: 'var(--color-drawer-2)',
      Rejected: 'var(--color-alarm)',
    });
  });
});
