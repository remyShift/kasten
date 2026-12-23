import { describe, expect, it } from 'vitest';
import { indexVault, type VaultFiles } from '@/testing/temp-vault';
import { deduceDateFormat, vaultDatesOf } from './date-format';

/** One note per value, each with it as its `due` property, as written: unquoted. */
const notesDated = (values: string[], folder = 'Notes'): VaultFiles =>
  Object.fromEntries(values.map((value, at) => [`${folder}/${at}.md`, `---\ndue: ${value}\n---\n`]));

const templatesFormat = (dateFormat: string): VaultFiles => ({
  '.obsidian/templates.json': JSON.stringify({ folder: 'Templates', dateFormat }),
});

const JANUARY_DAYS = 28;
const twoDigits = (number: number) => String(number).padStart(2, '0');
const dayAndMonth = (at: number) => [
  twoDigits((at % JANUARY_DAYS) + 1),
  twoDigits((Math.floor(at / JANUARY_DAYS) % 12) + 1),
];
const dayFirst = (count: number) =>
  Array.from({ length: count }, (_, at) => {
    const [day, month] = dayAndMonth(at);
    return `${day}-${month}-2026`;
  });
const iso = (count: number) =>
  Array.from({ length: count }, (_, at) => {
    const [day, month] = dayAndMonth(at);
    return `2026-${month}-${day}`;
  });

async function deduced(files: VaultFiles, config: Record<string, unknown> = {}) {
  const { db, settings } = await indexVault(files, config);
  return deduceDateFormat(db, settings);
}

describe('the date format deduced from the notes (ADR 0048)', () => {
  it("takes the format of Obsidian's templates once the notes hold it, though machine-written dates outnumber it", async () => {
    const files = {
      ...templatesFormat('DD-MM-YYYY'),
      ...notesDated(dayFirst(345), 'Tasks'),
      ...notesDated(iso(486), 'Offers'),
    };
    expect(await deduced(files)).toEqual({ format: 'DD-MM-YYYY', found: true });
  });

  it("takes the most frequent format when Obsidian's templates name none, or one no note holds", async () => {
    const notes = notesDated(['15-12-2026', '16-12-2026', '2026-12-17']);
    expect(await deduced(notes)).toEqual({ format: 'DD-MM-YYYY', found: true });
    expect(await deduced({ ...notes, ...templatesFormat('YYYY/MM/DD') })).toEqual({
      format: 'DD-MM-YYYY',
      found: true,
    });
    expect(await deduced(notesDated(['15-12-2026', '2026-12-16', '2026-12-17']))).toEqual({
      format: 'YYYY-MM-DD',
      found: true,
    });
  });

  it('lets the dates only one order fits settle those that fit both', async () => {
    const undecided = ['03-04-2026', '05-06-2026', '07-07-2026'];
    expect((await deduced(notesDated([...undecided, '15-12-2026']))).format).toBe('DD-MM-YYYY');
    expect((await deduced(notesDated([...undecided, '12-15-2026']))).format).toBe('MM-DD-YYYY');
    // Obsidian's own format, contradicted by the one date that tells, is not found in the notes.
    const contradicted = { ...notesDated([...undecided, '15-12-2026']), ...templatesFormat('MM-DD-YYYY') };
    expect((await deduced(contradicted)).format).toBe('DD-MM-YYYY');
  });

  it("asks Obsidian's format when no date tells the day from the month, and reads the day first without one", async () => {
    const undecided = notesDated(['03/04/2026', '05/06/2026']);
    expect((await deduced({ ...undecided, ...templatesFormat('MM/DD/YYYY') })).format).toBe('MM/DD/YYYY');
    expect((await deduced({ ...undecided, ...templatesFormat('YYYY-MM-DD') })).format).toBe('DD/MM/YYYY');
    expect((await deduced(undecided)).format).toBe('DD/MM/YYYY');
  });

  it('tells dates written without a leading zero from the others', async () => {
    expect((await deduced(notesDated(['5/12/2026', '15/12/2026']))).format).toBe('D/M/YYYY');
    expect((await deduced(notesDated(['05/12/2026', '15/12/2026']))).format).toBe('DD/MM/YYYY');
  });

  it("finds a format of its own in Obsidian's templates, in the vault's language", async () => {
    const files = { ...notesDated(['3 décembre 2026']), ...templatesFormat('D MMMM YYYY') };
    expect(await deduced(files, { locale: 'fr' })).toEqual({ format: 'D MMMM YYYY', found: true });
  });

  it('counts only whole dates: not a date in a sentence, a time, a list or a history line', async () => {
    const files = {
      'a.md':
        '---\ndue: 2026-12-15\nnote: before 15-12-2026\nat: 15-12-2026 10:30\nhistory:\n  - 15-12-2026 Done\n---\n',
      'b.md': '---\nversion: 1.2.3\nphone: 01-02-03\nend: 31-02-2026\n---\n',
    };
    expect(await deduced(files)).toEqual({ format: 'YYYY-MM-DD', found: true });
  });

  it("falls back on Obsidian's format when no note holds a date, then on YYYY-MM-DD", async () => {
    const undated = { 'a.md': 'No property here.' };
    expect(await deduced({ ...undated, ...templatesFormat('DD/MM/YYYY') })).toEqual({
      format: 'DD/MM/YYYY',
      found: false,
    });
    expect(await deduced(undated)).toEqual({ format: 'YYYY-MM-DD', found: false });
    // A format that does not name one day, or carries a time, cannot write a date property.
    expect((await deduced({ ...undated, ...templatesFormat('MMMM YYYY') })).format).toBe('YYYY-MM-DD');
    expect((await deduced({ ...undated, ...templatesFormat('DD-MM-YYYY HH:mm') })).format).toBe('YYYY-MM-DD');
  });
});

describe("the vault's dates", () => {
  it('follow the config, then what was deduced, in the language of the vault', async () => {
    const { db, settings } = await indexVault(notesDated(['15-12-2026']), { locale: 'fr' });
    expect(vaultDatesOf(settings, deduceDateFormat(db, settings))).toEqual({ format: 'DD-MM-YYYY', locale: 'fr' });
    const chosen = await indexVault(notesDated(['15-12-2026']), { dateFormat: 'D.M.YYYY' });
    expect(vaultDatesOf(chosen.settings, chosen.dateFormat)).toEqual({ format: 'D.M.YYYY', locale: 'en' });
  });

  it('are deduced with the index each time the vault is read', async () => {
    const vault = await indexVault(notesDated(['15-12-2026']));
    expect(vault.dateFormat).toEqual({ format: 'DD-MM-YYYY', found: true });
  });
});
