import { describe, expect, it } from 'vitest';
import { en } from './en';
import { fr } from './fr';
import { LANGUAGES } from './language';
import { messagesFor } from './messages';
import { sharedMessagesFor } from './shared-messages';

/** Functions noted with their arity, so both languages can be compared. */
function shape(value: unknown, path = ''): string[] {
  if (typeof value === 'function') return [`${path}()${value.length}`];
  if (value && typeof value === 'object')
    return Object.entries(value).flatMap(([k, v]) => shape(v, path ? `${path}.${k}` : k));
  return [path];
}

function strings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (value && typeof value === 'object') return Object.values(value).flatMap(strings);
  return [];
}

describe('dictionaries', () => {
  it('give English every key French has, including the ones the type does not pin (Records), with the same arguments', () => {
    expect(shape(en).sort()).toEqual(shape(fr).sort());
  });

  it('leave no English string empty', () => {
    expect(strings(en).filter((s) => s.trim() === '')).toEqual([]);
  });

  it('pick the dictionary of a language', () => {
    expect(messagesFor('fr')).toBe(fr);
    expect(messagesFor('en')).toBe(en);
  });

  it.each(LANGUAGES)('give the pages shared with the Obsidian plugin the same texts as on the site: %s', (language) => {
    expect(messagesFor(language)).toMatchObject(sharedMessagesFor(language));
  });
});

describe('the names of the pages', () => {
  it('are plain words, in the header as on the pages', () => {
    expect(Object.values(fr.sections)).toEqual([
      'Accueil',
      'Dossiers',
      'Graphe',
      'Projets',
      'Assistant',
      'Statistiques',
    ]);
    expect(Object.values(en.sections)).toEqual(['Home', 'Folders', 'Graph', 'Projects', 'Assistant', 'Statistics']);
    expect([fr.projects.title, fr.registers.title]).toEqual([fr.sections.projects, fr.sections.registers]);
    expect([en.projects.title, en.registers.title]).toEqual([en.sections.projects, en.sections.registers]);
  });

  it('never come back under the names they had', () => {
    expect(strings(fr).filter((text) => /bureau|liège|archiviste|registres/i.test(text))).toEqual([]);
    expect(strings(en).filter((text) => /\bdesk\b|\bcork|archivist|registers/i.test(text))).toEqual([]);
  });
});

describe('the header plate', () => {
  it('reads KASTEN in both languages, then the owner when the config names one', () => {
    for (const messages of [fr, en]) {
      expect(messages.header.plate('')).toBe('KASTEN');
      expect(messages.header.plate('Rémy')).toBe('KASTEN · RÉMY');
    }
  });
});

describe('English plurals', () => {
  it('treat zero as plural and one as singular, unlike French', () => {
    expect(en.drawer.notes(0)).toBe('0 cards');
    expect(en.drawer.notes(1)).toBe('1 card');
    expect(en.drawer.notes(2)).toBe('2 cards');
    expect(en.corkboard.citations(1)).toBe('1 backlink');
    expect(en.corkboard.citations(0)).toBe('0 backlinks');
    expect(en.registers.days.activity.count(1)).toBe('1 visit');
    expect(en.registers.days.activity.count(1200)).toBe('1,200 visits');
    expect(en.registers.more(1)).toBe('and 1 more');
  });

  it('format numbers the English way', () => {
    expect(en.header.noteCount(1234)).toBe('1,234 cards, filed.');
    expect(en.registers.kpiNote.perNote(2.345)).toBe('2.3 per card');
  });
});
