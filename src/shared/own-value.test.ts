import { describe, expect, it } from 'vitest';
import { ownValue } from './own-value';

describe('ownValue', () => {
  it('gives the value a record holds under its own key', () => {
    expect(ownValue({ Done: 'green' }, 'Done')).toBe('green');
  });

  it('gives nothing for a missing key, even one every object inherits', () => {
    expect(ownValue({ Done: 'green' }, 'To do')).toBeUndefined();
    expect(ownValue({ Done: 'green' }, 'constructor')).toBeUndefined();
    expect(ownValue({ Done: 'green' }, 'toString')).toBeUndefined();
  });
});
