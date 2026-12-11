import { describe, expect, it } from 'vitest';
import { resolveLanguage } from './language';

describe('resolveLanguage', () => {
  it('follows the cookie when it names a known language', () => {
    expect(resolveLanguage('en', 'fr-FR,fr;q=0.9')).toBe('en');
    expect(resolveLanguage('fr', 'en-US,en;q=0.9')).toBe('fr');
  });

  it('ignores a cookie it does not know and falls back to the browser', () => {
    expect(resolveLanguage('de', 'fr-FR,fr;q=0.9')).toBe('fr');
    expect(resolveLanguage('', 'fr')).toBe('fr');
  });

  it('takes the first of French or English in the browser preference order', () => {
    expect(resolveLanguage(undefined, 'fr-FR,fr;q=0.9,en-US;q=0.8,en;q=0.7')).toBe('fr');
    expect(resolveLanguage(undefined, 'en-GB,en;q=0.9,fr;q=0.8')).toBe('en');
    expect(resolveLanguage(undefined, 'de-DE,de;q=0.9,fr;q=0.8,en;q=0.7')).toBe('fr');
    expect(resolveLanguage(undefined, 'de-DE,de;q=0.9,en;q=0.8,fr;q=0.7')).toBe('en');
  });

  it('reads the quality values rather than the order they are written in', () => {
    expect(resolveLanguage(undefined, 'en;q=0.5,fr;q=0.9')).toBe('fr');
    expect(resolveLanguage(undefined, 'FR-ca, en;q=0.1')).toBe('fr');
  });

  it('skips a language the browser refuses with q=0', () => {
    expect(resolveLanguage(undefined, 'fr;q=0,en;q=0.5')).toBe('en');
  });

  it('reads the q parameter whatever its case, and keeps qualities between 0 and 1', () => {
    expect(resolveLanguage(undefined, 'fr;Q=0, en;q=0.5')).toBe('en');
    expect(resolveLanguage(undefined, 'en;q=7, fr;q=1')).toBe('en');
    expect(resolveLanguage(undefined, 'fr;q=-1, en;q=0.1')).toBe('en');
  });

  it('defaults to English when neither the cookie nor the browser says French', () => {
    expect(resolveLanguage(undefined, null)).toBe('en');
    expect(resolveLanguage(undefined, '')).toBe('en');
    expect(resolveLanguage(undefined, 'de-DE,ja;q=0.5,*;q=0.1')).toBe('en');
  });
});
