import { describe, expect, it } from 'vitest';
import { tempVault } from '@/testing/temp-vault';
import { siteVault } from './site-vault';
import { readTemplate, renderDailyTemplate, renderTemplate } from './templates';

const now = new Date(2026, 11, 11, 9, 5);
const context = { title: 'Idea', now, locale: 'en', formats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' } };

describe('renderTemplate', () => {
  it('fills the title, date and time with the default formats', () => {
    expect(renderTemplate('# {{title}}\ncreated {{date}} at {{time}}', context)).toBe(
      '# Idea\ncreated 2026-12-11 at 09:05',
    );
  });

  it('uses the formats given inside a variable', () => {
    expect(renderTemplate('{{date:DD/MM/YYYY}} {{time:h:mm A}} {{date:dddd}}', context)).toBe(
      '11/12/2026 9:05 AM Friday',
    );
  });

  it('follows the formats of the vault', () => {
    expect(
      renderTemplate('{{date}} {{time}}', { ...context, formats: { dateFormat: 'DD-MM-YYYY', timeFormat: 'HH[h]mm' } }),
    ).toBe('11-12-2026 09h05');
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

describe('renderDailyTemplate', () => {
  // As Obsidian's Daily notes: the note's own date, in the daily format, with the time of creation.
  const daily = { date: new Date(2026, 11, 11), now, format: 'DD-MM-YYYY', locale: 'en' };

  it('writes the date and the title in the daily format, the time as HH:mm', () => {
    expect(renderDailyTemplate('{{date}} {{title}} {{time}}', daily)).toBe('11-12-2026 11-12-2026 09:05');
  });

  it("formats the daily note's date and the time with a format given inside the variable", () => {
    expect(renderDailyTemplate('{{date:dddd D MMMM}} {{time:HH[h]mm}}', daily)).toBe('Friday 11 December 09h05');
    expect(renderDailyTemplate('{{date:dddd D MMMM}}', { ...daily, date: new Date(2026, 11, 10), locale: 'fr' })).toBe(
      'jeudi 10 décembre',
    );
  });

  it('writes yesterday and tomorrow in the daily format', () => {
    expect(renderDailyTemplate('{{yesterday}} {{ tomorrow }}', daily)).toBe('10-12-2026 12-12-2026');
  });

  it('shifts the date by an offset, as the daily notes interface does', () => {
    expect(
      renderDailyTemplate(
        '{{date+1d:YYYY-MM-DD}} {{date-1w:DD/MM}} {{date+1d}} {{date+1M:MMMM}} {{time+2h:HH:mm}}',
        daily,
      ),
    ).toBe('2026-12-12 04/12 12-12-2026 January 11:05');
  });

  it('leaves unknown variables as they are', () => {
    expect(renderDailyTemplate('{{foo}} {{tp.date.now()}}', daily)).toBe('{{foo}} {{tp.date.now()}}');
  });
});

describe('readTemplate', () => {
  it('reads a template by its vault path, with or without .md, and leaves out a byte order mark', async () => {
    const vault = siteVault(
      tempVault({ 'Models/Task.md': '\uFEFF---\nstatus:\n---\n', 'Models/Plain.md': '# {{title}}\n' }),
    );
    expect(await readTemplate(vault, 'Models/Task')).toBe('---\nstatus:\n---\n');
    expect(await readTemplate(vault, 'Models/Plain.md')).toBe('# {{title}}\n');
    expect(await readTemplate(vault, 'Models/Missing')).toBeNull();
    expect(await readTemplate(vault, null)).toBeNull();
  });
});
