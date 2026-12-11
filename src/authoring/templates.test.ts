import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readTemplate, renderTemplate, withTemplate } from './templates';

const now = new Date(2026, 11, 11, 9, 5);
const context = { title: 'Idea', now, locale: 'en', formats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' } };

describe('renderTemplate', () => {
  it('fills the title, date and time with the default formats', () => {
    expect(renderTemplate('# {{title}}\ncreated {{date}} at {{time}}', context)).toBe('# Idea\ncreated 2026-12-11 at 09:05');
  });

  it('uses the formats given inside a variable', () => {
    expect(renderTemplate('{{date:DD/MM/YYYY}} {{time:h:mm A}} {{date:dddd}}', context)).toBe('11/12/2026 9:05 AM Friday');
  });

  it('follows the formats of the vault', () => {
    expect(renderTemplate('{{date}} {{time}}', { ...context, formats: { dateFormat: 'DD-MM-YYYY', timeFormat: 'HH[h]mm' } })).toBe('11-12-2026 09h05');
  });

  it('writes month and weekday names in the vault locale', () => {
    expect(renderTemplate('{{date:dddd D MMMM}}', { ...context, locale: 'fr' })).toBe('vendredi 11 décembre');
  });

  it('accepts spaces and any case in the variable name, as Obsidian does', () => {
    expect(renderTemplate('{{ Title }} {{DATE}}', context)).toBe('Idea 2026-12-11');
  });

  it('leaves unknown variables as they are', () => {
    expect(renderTemplate('{{foo}} {{ date:YYYY }} {{tp.date.now()}}', context)).toBe('{{foo}} 2026 {{tp.date.now()}}');
  });
});

describe('withTemplate', () => {
  it('puts the text after the rendered template, a blank line between them', () => {
    expect(withTemplate('---\ntype: fleeting\n---\n\n', 'My text')).toBe('---\ntype: fleeting\n---\n\nMy text');
  });

  it('keeps the text alone without a template, and the template alone without a text', () => {
    expect(withTemplate(null, 'My text')).toBe('My text');
    expect(withTemplate('# Title\n', '  ')).toBe('# Title\n');
  });
});

describe('readTemplate', () => {
  const vault = fileURLToPath(new URL('../../test/fixtures/vault', import.meta.url));

  it('reads a template by its vault path, with or without .md', async () => {
    expect(await readTemplate(vault, 'Templates/Daily.md')).toBe('# {{date}}\n');
    expect(await readTemplate(vault, 'Templates/Daily')).toBe('# {{date}}\n');
  });

  it('gives no template for a missing file, no path, or a path that leaves the vault', async () => {
    expect(await readTemplate(vault, 'Templates/Missing')).toBeNull();
    expect(await readTemplate(vault, null)).toBeNull();
    expect(await readTemplate(vault, '../config.json')).toBeNull();
    expect(await readTemplate(vault, '.obsidian/app.json')).toBeNull();
  });
});
