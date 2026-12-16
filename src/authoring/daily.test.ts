import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { NoDailyNotesError, openTodaysDaily, type DailyAuthoringSettings } from './daily';
import { InvalidNotePathError } from './vault-access';

const now = new Date(2026, 11, 11, 8, 30);
let vault: string;
let settings: DailyAuthoringSettings;

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'kasten-daily-'));
  mkdirSync(join(vault, 'Templates'));
  writeFileSync(
    join(vault, 'Templates', 'Day.md'),
    '# {{date:dddd D MMMM}}\n\n{{date}} at {{time}}, after {{yesterday}}\n',
  );
  settings = {
    vaultDir: vault,
    daily: { folder: 'Journal', pathFormat: 'YYYY/MMMM/DD-MM-YYYY', locale: 'fr' },
    dailyTemplate: 'Templates/Day',
  };
});

describe('openTodaysDaily', () => {
  it("creates today's daily note from the daily template, folders included", async () => {
    expect(await openTodaysDaily(settings, now)).toEqual({
      path: 'Journal/2026/décembre/11-12-2026.md',
      created: true,
    });
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'utf8')).toBe(
      '# vendredi 11 décembre\n\n11-12-2026 at 08:30, after 10-12-2026\n',
    );
  });

  it('returns the note already there without touching it', async () => {
    mkdirSync(join(vault, 'Journal', '2026', 'décembre'), { recursive: true });
    writeFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'already written');
    expect(await openTodaysDaily(settings, now)).toEqual({
      path: 'Journal/2026/décembre/11-12-2026.md',
      created: false,
    });
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'utf8')).toBe('already written');
  });

  it('finds the note in a folder whose name differs only by case, and never makes a twin folder', async () => {
    mkdirSync(join(vault, 'journal', '2026', 'Décembre'), { recursive: true });
    writeFileSync(join(vault, 'journal', '2026', 'Décembre', '11-12-2026.md'), 'already written');
    expect(await openTodaysDaily(settings, now)).toEqual({
      path: 'journal/2026/Décembre/11-12-2026.md',
      created: false,
    });
    expect(readdirSync(vault).sort()).toEqual(['Templates', 'journal']);
  });

  it('creates the note in an existing folder whose name differs only by case', async () => {
    mkdirSync(join(vault, 'Journal', '2026', 'Décembre'), { recursive: true });
    expect(await openTodaysDaily(settings, now)).toEqual({
      path: 'Journal/2026/Décembre/11-12-2026.md',
      created: true,
    });
    expect(readdirSync(join(vault, 'Journal', '2026'))).toEqual(['Décembre']);
  });

  it('opens a daily of today already indexed under folder names in another language, never making a twin', async () => {
    mkdirSync(join(vault, 'Journal', '2026', 'December'), { recursive: true });
    writeFileSync(join(vault, 'Journal', '2026', 'December', '11-12-2026.md'), 'already written');
    const known = ['Journal/2026/December/11-12-2026.md', 'Journal/2026/December/10-12-2026.md'];
    expect(await openTodaysDaily(settings, now, known)).toEqual({
      path: 'Journal/2026/December/11-12-2026.md',
      created: false,
    });
    expect(readdirSync(join(vault, 'Journal', '2026'))).toEqual(['December']);
  });

  it('creates the note when the indexed daily of today is gone from disk', async () => {
    expect(await openTodaysDaily(settings, now, ['Journal/2026/December/11-12-2026.md'])).toEqual({
      path: 'Journal/2026/décembre/11-12-2026.md',
      created: true,
    });
  });

  it('opens it twice without a duplicate', async () => {
    await openTodaysDaily(settings, now);
    expect(await openTodaysDaily(settings, now)).toEqual({
      path: 'Journal/2026/décembre/11-12-2026.md',
      created: false,
    });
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

  it('finds the note already there whatever the case of its name', async () => {
    const named = { ...settings, daily: { folder: 'Journal', pathFormat: 'D MMMM YYYY', locale: 'fr' } };
    mkdirSync(join(vault, 'Journal'));
    writeFileSync(join(vault, 'Journal', '11 Décembre 2026.MD'), 'already written');
    expect(await openTodaysDaily(named, now)).toEqual({ path: 'Journal/11 Décembre 2026.MD', created: false });
    expect(readdirSync(join(vault, 'Journal'))).toEqual(['11 Décembre 2026.MD']);
  });

  it('never opens nor creates a daily note outside the vault', async () => {
    const outside = `${basename(vault)}-outside`;
    mkdirSync(join(dirname(vault), outside));
    writeFileSync(join(dirname(vault), outside, '11-12-2026.md'), 'not in the vault');
    const escaping = { ...settings, daily: { folder: `../${outside}`, pathFormat: 'DD-MM-YYYY', locale: 'fr' } };
    await expect(openTodaysDaily(escaping, now)).rejects.toBeInstanceOf(InvalidNotePathError);
  });

  it('never starts from a template outside the vault or in a hidden folder', async () => {
    const outside = `${basename(vault)}-template.md`;
    writeFileSync(join(dirname(vault), outside), 'outside template');
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'day.md'), 'hidden template');
    await openTodaysDaily({ ...settings, dailyTemplate: `../${outside}` }, now);
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '11-12-2026.md'), 'utf8')).toBe('');
    await openTodaysDaily({ ...settings, dailyTemplate: '.obsidian/day' }, new Date(2026, 11, 12));
    expect(readFileSync(join(vault, 'Journal', '2026', 'décembre', '12-12-2026.md'), 'utf8')).toBe('');
  });
});
