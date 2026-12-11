import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { NoDailyNotesError, openTodaysDaily, type DailyAuthoringSettings } from './daily';

const now = new Date(2026, 11, 11, 8, 30);
let vault: string;
let settings: DailyAuthoringSettings;

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'tiroir-daily-'));
  mkdirSync(join(vault, 'Templates'));
  writeFileSync(join(vault, 'Templates', 'Day.md'), '# {{date:dddd D MMMM}}\n\n{{title}} at {{time}}\n');
  settings = {
    vaultDir: vault,
    daily: { folder: 'Journal', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'fr' },
    dailyTemplate: 'Templates/Day',
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
  };
});

describe('openTodaysDaily', () => {
  it("creates today's daily note from the daily template, folders included", async () => {
    expect(await openTodaysDaily(settings, now)).toEqual({ path: 'Journal/2026/décembre/11-12-2026.md', created: true });
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'utf8')).toBe('# vendredi 11 décembre\n\n11-12-2026 at 08:30\n');
  });

  it('returns the note already there without touching it', async () => {
    mkdirSync(join(vault, 'Journal', '2026', 'décembre'), { recursive: true });
    writeFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'already written');
    expect(await openTodaysDaily(settings, now)).toEqual({ path: 'Journal/2026/décembre/11-12-2026.md', created: false });
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'utf8')).toBe('already written');
  });

  it('finds the note in a folder whose name differs only by case, and never makes a twin folder', async () => {
    mkdirSync(join(vault, 'journal', '2026', 'Décembre'), { recursive: true });
    writeFileSync(join(vault, 'journal', '2026', 'Décembre', '11-12-2026.md'), 'already written');
    expect(await openTodaysDaily(settings, now)).toEqual({ path: 'journal/2026/Décembre/11-12-2026.md', created: false });
    expect(readdirSync(vault).sort()).toEqual(['Templates', 'journal']);
  });

  it('creates the note in an existing folder whose name differs only by case', async () => {
    mkdirSync(join(vault, 'Journal', '2026', 'Décembre'), { recursive: true });
    expect(await openTodaysDaily(settings, now)).toEqual({ path: 'Journal/2026/Décembre/11-12-2026.md', created: true });
    expect(readdirSync(join(vault, 'Journal', '2026'))).toEqual(['Décembre']);
  });

  it('opens it twice without a duplicate', async () => {
    await openTodaysDaily(settings, now);
    expect(await openTodaysDaily(settings, now)).toEqual({ path: 'Journal/2026/décembre/11-12-2026.md', created: false });
    expect(readdirSync(join(vault, 'Journal', '2026', 'décembre'))).toEqual(['11-12-2026.md']);
  });

  it('creates an empty note when the template is missing or not set', async () => {
    expect((await openTodaysDaily({ ...settings, dailyTemplate: 'Templates/Gone' }, now)).created).toBe(true);
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'utf8')).toBe('');
    const next = new Date(2026, 11, 12);
    await openTodaysDaily({ ...settings, dailyTemplate: null }, next);
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '12-12-2026.md'), 'utf8')).toBe('');
  });

  it('says clearly when the vault has no daily notes configured', async () => {
    await expect(openTodaysDaily({ ...settings, daily: null }, now)).rejects.toBeInstanceOf(NoDailyNotesError);
  });
});
