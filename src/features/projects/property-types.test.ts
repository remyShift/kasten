import { describe, expect, it } from 'vitest';
import { changedProperties, fromInput, isPropertyName, kindOf, toInput } from './property-types';

describe('property types', () => {
  it('reads the kind of a property from its value, as Obsidian shows it', () => {
    expect(kindOf('high')).toBe('text');
    expect(kindOf('2026-12-20')).toBe('date');
    expect(kindOf('2026-12-20T10:00:00')).toBe('text');
    expect(kindOf(3)).toBe('number');
    expect(kindOf(false)).toBe('checkbox');
    expect(kindOf(['a', 1])).toBe('list');
  });

  it('turns a value into what its field shows, and back', () => {
    expect(toInput(['a', 1], 'list')).toBe('a\n1');
    expect(toInput(3, 'number')).toBe('3');
    expect(toInput(true, 'checkbox')).toBe(true);
    expect(fromInput('list', ' a \n\n b ')).toEqual({ ok: true, value: ['a', 'b'] });
    expect(fromInput('number', '2.5')).toEqual({ ok: true, value: 2.5 });
    expect(fromInput('number', 'two')).toEqual({ ok: false });
    expect(fromInput('checkbox', false)).toEqual({ ok: true, value: false });
    expect(fromInput('date', '2026-12-20')).toEqual({ ok: true, value: '2026-12-20' });
    expect(fromInput('text', ' kept as typed ')).toEqual({ ok: true, value: ' kept as typed ' });
  });

  it('shows an unquoted link, which YAML reads as a list in a list, as the link it was written as', () => {
    expect(kindOf([['Brand guide']])).toBe('list');
    expect(toInput([['Brand guide'], 'x'], 'list')).toBe('[[Brand guide]]\nx');
    expect(fromInput('list', '[[Brand guide]]\nx')).toEqual({ ok: true, value: ['[[Brand guide]]', 'x'] });
  });

  it('removes a property left empty, since an empty property reads as none', () => {
    expect(fromInput('text', '   ')).toEqual({ ok: true, value: null });
    expect(fromInput('number', '')).toEqual({ ok: true, value: null });
    expect(fromInput('date', '')).toEqual({ ok: true, value: null });
    expect(fromInput('list', '\n')).toEqual({ ok: true, value: null });
  });

  it('accepts the property names YAML reads back as written', () => {
    expect(isPropertyName('due date')).toBe(true);
    expect(isPropertyName('échéance')).toBe(true);
    expect(isPropertyName('_id')).toBe(true);
    expect(isPropertyName('a: b')).toBe(false);
    expect(isPropertyName('1st')).toBe(false);
    expect(isPropertyName(' lead')).toBe(false);
    expect(isPropertyName('')).toBe(false);
  });

  it('sends only what changed, each with the value the user saw', () => {
    const before = { status: 'To do', size: 3, tags: ['a'], owner: 'Sam' };
    const after = { status: 'To do', size: 5, tags: ['a'], priority: 'high' };
    expect(changedProperties(before, after)).toEqual({
      set: { size: 5, owner: null, priority: 'high' },
      expect: { size: 3, owner: 'Sam', priority: null },
    });
    expect(changedProperties(before, { ...before })).toBeNull();
  });
});
