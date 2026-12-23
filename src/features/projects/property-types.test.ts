import { describe, expect, it } from 'vitest';
import { changedProperties, fromInput, isPropertyName, kindOf, toInput } from './property-types';

const ISO = { format: 'YYYY-MM-DD', locale: 'en' };
const DAY_FIRST = { format: 'DD-MM-YYYY', locale: 'en' };

describe('property types', () => {
  it('reads the kind of a property from its value, as Obsidian shows it', () => {
    expect(kindOf('high', ISO)).toBe('text');
    expect(kindOf('2026-12-20', ISO)).toBe('date');
    expect(kindOf('2026-12-20T10:00:00', ISO)).toBe('text');
    expect(kindOf(3, ISO)).toBe('number');
    expect(kindOf(false, ISO)).toBe('checkbox');
    expect(kindOf(['a', 1], ISO)).toBe('list');
  });

  it('turns a value into what its field shows, and back', () => {
    expect(toInput(['a', 1], 'list', ISO)).toBe('a\n1');
    expect(toInput(3, 'number', ISO)).toBe('3');
    expect(toInput(true, 'checkbox', ISO)).toBe(true);
    expect(fromInput('list', ' a \n\n b ', ISO)).toEqual({ ok: true, value: ['a', 'b'] });
    expect(fromInput('number', '2.5', ISO)).toEqual({ ok: true, value: 2.5 });
    expect(fromInput('number', 'two', ISO)).toEqual({ ok: false });
    expect(fromInput('checkbox', false, ISO)).toEqual({ ok: true, value: false });
    expect(fromInput('date', '2026-12-20', ISO)).toEqual({ ok: true, value: '2026-12-20' });
    expect(fromInput('text', ' kept as typed ', ISO)).toEqual({ ok: true, value: ' kept as typed ' });
  });

  it("takes for a date what is written in the vault's format or as YYYY-MM-DD, which Obsidian writes", () => {
    expect(kindOf('15-12-2026', DAY_FIRST)).toBe('date');
    expect(kindOf('2026-12-15', DAY_FIRST)).toBe('date');
    expect(kindOf('31-02-2026', DAY_FIRST)).toBe('text');
    expect(kindOf('15-12-2026 10:00', DAY_FIRST)).toBe('text');
    expect(kindOf('15-12-2026', ISO)).toBe('text');
  });

  it('gives a date field YYYY-MM-DD, the only one a browser takes, and writes it back in its format', () => {
    expect(toInput('15-12-2026', 'date', DAY_FIRST)).toBe('2026-12-15');
    expect(toInput('2026-12-15', 'date', DAY_FIRST)).toBe('2026-12-15');
    expect(fromInput('date', '2026-12-15', DAY_FIRST)).toEqual({ ok: true, value: '15-12-2026' });
    expect(fromInput('date', '2026-12-03', { format: 'D MMMM YYYY', locale: 'fr' })).toEqual({
      ok: true,
      value: '3 décembre 2026',
    });
  });

  it('refuses a date its format could not write back as the same day', () => {
    expect(fromInput('date', '15-12-2026', DAY_FIRST)).toEqual({ ok: false });
    // A year still being typed.
    expect(fromInput('date', '0002-12-15', DAY_FIRST)).toEqual({ ok: false });
    expect(fromInput('date', '1926-12-15', { format: 'DD/MM/YY', locale: 'en' })).toEqual({ ok: false });
  });

  it('shows an unquoted link, which YAML reads as a list in a list, as the link it was written as', () => {
    expect(kindOf([['Brand guide']], ISO)).toBe('list');
    expect(toInput([['Brand guide'], 'x'], 'list', ISO)).toBe('[[Brand guide]]\nx');
    expect(fromInput('list', '[[Brand guide]]\nx', ISO)).toEqual({ ok: true, value: ['[[Brand guide]]', 'x'] });
  });

  it('removes a property left empty, since an empty property reads as none', () => {
    expect(fromInput('text', '   ', ISO)).toEqual({ ok: true, value: null });
    expect(fromInput('number', '', ISO)).toEqual({ ok: true, value: null });
    expect(fromInput('date', '', ISO)).toEqual({ ok: true, value: null });
    expect(fromInput('list', '\n', ISO)).toEqual({ ok: true, value: null });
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
