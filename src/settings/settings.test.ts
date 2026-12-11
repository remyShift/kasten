import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readObsidianSettings } from './obsidian-settings';
import { loadSettings, resolveSettings } from './settings';
import { userConfigSchema } from './user-config';

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/', import.meta.url));

describe('readObsidianSettings', () => {
  it('reads daily notes, templates and new note settings', async () => {
    expect(await readObsidianSettings(`${FIXTURES}vault`)).toEqual({
      daily: { folder: 'Journal', format: 'DD-MM-YYYY', template: 'Templates/Daily.md' },
      templatesFolder: 'Templates',
      newNoteFolder: 'Inbox',
    });
  });

  it('returns empty settings for a folder that is not an Obsidian vault', async () => {
    expect(await readObsidianSettings(FIXTURES)).toEqual({ daily: null, templatesFolder: null, newNoteFolder: null });
  });
});

describe('resolveSettings', () => {
  const obsidian = { daily: { folder: 'Journal', format: 'DD-MM-YYYY', template: null }, templatesFolder: null, newNoteFolder: null };

  it('lets the user config override Obsidian settings', () => {
    const user = userConfigSchema.parse({ vaultDir: '.', daily: { folder: 'Days', pathFormat: 'YYYY/DD-MM-YYYY' } });
    expect(resolveSettings(user, '/v', obsidian).daily).toEqual({ folder: 'Days', pathFormat: 'YYYY/DD-MM-YYYY', locale: 'en' });
  });

  it('falls back to Obsidian settings, then to no daily notes at all', () => {
    const user = userConfigSchema.parse({ vaultDir: '.' });
    expect(resolveSettings(user, '/v', obsidian).daily).toEqual({ folder: 'Journal', pathFormat: 'DD-MM-YYYY', locale: 'en' });
    expect(resolveSettings(user, '/v', { ...obsidian, daily: null }).daily).toBeNull();
  });
});

describe('loadSettings', () => {
  it('resolves the vault next to the config file and excludes templates', async () => {
    const settings = await loadSettings(`${FIXTURES}config.json`);
    expect(settings.vaultDir).toBe(`${FIXTURES}vault`);
    expect(settings.exclude).toEqual(['Templates/**', 'Templates/Daily.md']);
    expect(settings.captureFolder).toBe('Inbox');
    expect(settings.drawers).toBe('auto');
    expect(settings.semanticSearch).toBeNull();
  });
});
