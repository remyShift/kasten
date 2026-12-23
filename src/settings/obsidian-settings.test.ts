import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { obsidianSettingsFrom, readObsidianSettings, readTrashOption } from './obsidian-settings';

function vaultWithApp(app: string | null): string {
  const vault = mkdtempSync(join(tmpdir(), 'kasten-obsidian-'));
  mkdirSync(join(vault, '.obsidian'));
  if (app !== null) writeFileSync(join(vault, '.obsidian', 'app.json'), app);
  return vault;
}

describe('readObsidianSettings', () => {
  function vaultWithTemplates(folders: Record<string, string>): string {
    const vault = mkdtempSync(join(tmpdir(), 'kasten-obsidian-'));
    for (const [configDir, templates] of Object.entries(folders)) {
      mkdirSync(join(vault, configDir));
      writeFileSync(join(vault, configDir, 'templates.json'), JSON.stringify({ folder: templates }));
    }
    return vault;
  }

  it('reads the .obsidian folder unless told otherwise', async () => {
    const vault = vaultWithTemplates({ '.obsidian': 'Templates', '.obsidian-work': 'Work templates' });
    expect((await readObsidianSettings(vault)).templatesFolder).toBe('Templates');
  });

  it('reads the config folder the caller names, for a vault where Obsidian keeps its settings elsewhere', async () => {
    const vault = vaultWithTemplates({ '.obsidian': 'Templates', '.obsidian-work': 'Work templates' });
    expect((await readObsidianSettings(vault, '.obsidian-work')).templatesFolder).toBe('Work templates');
  });
});

describe('obsidianSettingsFrom', () => {
  const settingsOf = (files: Record<string, string>) => obsidianSettingsFrom(async (path) => files[path] ?? null);
  const DEFAULTS = {
    daily: null,
    templatesFolder: null,
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
    templatesDateFormat: null,
    newNoteFolder: null,
    strictLineBreaks: false,
    dataviewJsKeyword: 'dataviewjs',
  };

  it('reads every setting through the reader the caller gives, by its path in the config folder', async () => {
    const settings = await settingsOf({
      'daily-notes.json': '{"folder":"Journal","format":"DD-MM-YYYY","template":"Templates/Daily"}',
      'templates.json': '{"folder":"Templates","dateFormat":"DD/MM/YYYY","timeFormat":"HH[h]mm"}',
      'app.json': '{"newFileLocation":"folder","newFileFolderPath":"Inbox","strictLineBreaks":true}',
      'plugins/dataview/data.json': '{"dataviewJsKeyword":"djs"}',
    });
    expect(settings).toEqual({
      daily: { folder: 'Journal', format: 'DD-MM-YYYY', template: 'Templates/Daily' },
      templatesFolder: 'Templates',
      templateFormats: { dateFormat: 'DD/MM/YYYY', timeFormat: 'HH[h]mm' },
      templatesDateFormat: 'DD/MM/YYYY',
      newNoteFolder: 'Inbox',
      strictLineBreaks: true,
      dataviewJsKeyword: 'djs',
    });
  });

  it('takes the daily notes of the Periodic Notes plugin first, and those of an enabled core plugin without its file', async () => {
    const periodic = { 'plugins/periodic-notes/data.json': '{"daily":{"enabled":true,"folder":"Periodic"}}' };
    const core = { 'daily-notes.json': '{"folder":"Core"}' };
    expect((await settingsOf({ ...periodic, ...core })).daily?.folder).toBe('Periodic');
    const byDefault = { folder: '', format: 'YYYY-MM-DD', template: null };
    expect((await settingsOf({ 'core-plugins.json': '{"daily-notes":true}' })).daily).toEqual(byDefault);
    expect((await settingsOf({ 'core-plugins.json': '["daily-notes"]' })).daily).toEqual(byDefault);
  });

  it("gives Obsidian's defaults for a file that is absent, malformed or that the reader fails on", async () => {
    expect(await settingsOf({})).toEqual(DEFAULTS);
    expect(await settingsOf({ 'app.json': '{not json', 'templates.json': '"text"', 'daily-notes.json': '' })).toEqual(
      DEFAULTS,
    );
    expect(await obsidianSettingsFrom(() => Promise.reject(new Error('no such file')))).toEqual(DEFAULTS);
  });
});

describe('readTrashOption', () => {
  it('reads where Obsidian sends a deleted note', async () => {
    expect(await readTrashOption(vaultWithApp('{"trashOption":"local"}'))).toBe('local');
    expect(await readTrashOption(vaultWithApp('{"trashOption":"none"}'))).toBe('none');
    expect(await readTrashOption(vaultWithApp('{"trashOption":"system"}'))).toBe('system');
  });

  it("falls back on Obsidian's default, the system trash, when the setting is absent, unknown or unreadable", async () => {
    expect(await readTrashOption(vaultWithApp('{"newFileLocation":"folder"}'))).toBe('system');
    expect(await readTrashOption(vaultWithApp('{"trashOption":"shredder"}'))).toBe('system');
    expect(await readTrashOption(vaultWithApp('{not json'))).toBe('system');
    expect(await readTrashOption(vaultWithApp(null))).toBe('system');
  });
});
