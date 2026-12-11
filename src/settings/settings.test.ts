import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { readObsidianSettings } from './obsidian-settings';
import { dataDir, loadSettings, resolveSettings } from './settings';
import { userConfigSchema } from './user-config';

const FIXTURES = fileURLToPath(new URL('../../test/fixtures/', import.meta.url));

describe('readObsidianSettings', () => {
  it('reads daily notes, templates and new note settings', async () => {
    expect(await readObsidianSettings(`${FIXTURES}vault`)).toEqual({
      daily: { folder: 'Journal', format: 'DD-MM-YYYY', template: 'Templates/Daily.md' },
      templatesFolder: 'Templates',
      templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
      newNoteFolder: 'Inbox',
      strictLineBreaks: false,
    });
  });

  it("reads the date and time formats of Obsidian's Templates plugin", async () => {
    const vault = mkdtempSync(join(tmpdir(), 'tiroir-templates-'));
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'templates.json'), JSON.stringify({ folder: 'T', dateFormat: 'DD/MM/YYYY', timeFormat: 'HH[h]mm' }));
    expect((await readObsidianSettings(vault)).templateFormats).toEqual({ dateFormat: 'DD/MM/YYYY', timeFormat: 'HH[h]mm' });
  });

  it('returns empty settings for a folder that is not an Obsidian vault', async () => {
    expect(await readObsidianSettings(FIXTURES)).toEqual({
      daily: null,
      templatesFolder: null,
      templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
      newNoteFolder: null,
      strictLineBreaks: false,
    });
  });
});

describe('readObsidianSettings defaults', () => {
  it('uses the core Daily notes defaults when the plugin is on but never configured', async () => {
    const vault = mkdtempSync(join(tmpdir(), 'tiroir-core-'));
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'core-plugins.json'), JSON.stringify({ 'daily-notes': true }));
    expect((await readObsidianSettings(vault)).daily).toEqual({ folder: '', format: 'YYYY-MM-DD', template: null });
  });
});

describe('readObsidianSettings, older formats', () => {
  it('accepts core-plugins.json as a list of enabled plugins', async () => {
    const vault = mkdtempSync(join(tmpdir(), 'tiroir-core-list-'));
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'core-plugins.json'), JSON.stringify(['file-explorer', 'daily-notes']));
    expect((await readObsidianSettings(vault)).daily).toEqual({ folder: '', format: 'YYYY-MM-DD', template: null });
  });
});

describe('resolveSettings', () => {
  const templateFormats = { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' };
  const obsidian = {
    daily: { folder: 'Journal', format: 'DD-MM-YYYY', template: null },
    templatesFolder: null,
    templateFormats,
    newNoteFolder: null,
    strictLineBreaks: true,
  };

  it('lets the user config override Obsidian settings', () => {
    const user = userConfigSchema.parse({ vaultDir: '.', daily: { folder: 'Days', pathFormat: 'YYYY/DD-MM-YYYY' } });
    expect(resolveSettings(user, '/v', obsidian).daily).toEqual({ folder: 'Days', pathFormat: 'YYYY/DD-MM-YYYY', locale: 'en' });
  });

  it('accepts a daily path format without a folder', () => {
    const user = userConfigSchema.parse({ vaultDir: '.', daily: { pathFormat: 'YYYY-MM-DD' } });
    expect(resolveSettings(user, '/v', { ...obsidian, daily: null }).daily).toEqual({ folder: '', pathFormat: 'YYYY-MM-DD', locale: 'en' });
  });

  it('normalizes configured folders', () => {
    const user = userConfigSchema.parse({
      vaultDir: '.',
      daily: { folder: '/Days/', pathFormat: 'YYYY-MM-DD' },
      captureFolder: 'Inbox/',
      drawers: [{ label: 'Code', folder: 'Notes/Code/' }],
      shelves: [{ label: 'Next', folder: '/Writing/Next' }],
    });
    const settings = resolveSettings(user, '/v', obsidian);
    expect(settings.daily?.folder).toBe('Days');
    expect(settings.captureFolder).toBe('Inbox');
    expect(settings.drawers).toEqual([{ label: 'Code', folder: 'Notes/Code' }]);
    expect(settings.shelves[0].folder).toBe('Writing/Next');
  });

  it("keeps Obsidian's daily template and template formats", () => {
    const user = userConfigSchema.parse({ vaultDir: '.' });
    const settings = resolveSettings(user, '/v', { ...obsidian, daily: { ...obsidian.daily, template: 'Templates/Day' }, templateFormats: { dateFormat: 'L', timeFormat: 'LT' } });
    expect(settings.dailyTemplate).toBe('Templates/Day');
    expect(settings.templateFormats).toEqual({ dateFormat: 'L', timeFormat: 'LT' });
    expect(resolveSettings(user, '/v', obsidian).dailyTemplate).toBeNull();
  });

  it('takes the capture template from the user config, normalized and kept out of the index', () => {
    const user = userConfigSchema.parse({ vaultDir: '.', captureTemplate: '/Models/Capture' });
    const settings = resolveSettings(user, '/v', obsidian);
    expect(settings.captureTemplate).toBe('Models/Capture');
    expect(settings.exclude).toContain('Models/Capture.md');
    expect(resolveSettings(userConfigSchema.parse({ vaultDir: '.' }), '/v', obsidian).captureTemplate).toBeNull();
  });

  it("follows Obsidian's line break setting", () => {
    const user = userConfigSchema.parse({ vaultDir: '.' });
    expect(resolveSettings(user, '/v', obsidian).strictLineBreaks).toBe(true);
  });

  it('normalizes the templates folder read from Obsidian', () => {
    const user = userConfigSchema.parse({ vaultDir: '.' });
    expect(resolveSettings(user, '/v', { ...obsidian, templatesFolder: 'Templates/' }).exclude).toEqual(['Templates/**']);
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
    expect(settings.exclude).toEqual(['Templates/**', 'Templates/Daily.md', 'Templates/Capture.md']);
    expect(settings.captureFolder).toBe('Inbox');
    expect(settings.captureTemplate).toBe('Templates/Capture');
    expect(settings.drawers).toBe('auto');
    expect(settings.strictLineBreaks).toBe(false);
    expect(settings.semanticSearch).toBeNull();
    expect(settings.archivist).toEqual({ defaultMode: 'search', local: null, claude: null });
  });
});

describe('archivist settings', () => {
  const obsidian = {
    daily: null,
    templatesFolder: null,
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
    newNoteFolder: null,
    strictLineBreaks: false,
  };

  it('offers only the modes that have a config block, search always', () => {
    const user = userConfigSchema.parse({ vaultDir: '.', archivist: { defaultMode: 'claude', claude: {} } });
    expect(resolveSettings(user, '/v', obsidian).archivist).toEqual({
      defaultMode: 'claude',
      local: null,
      claude: { model: 'sonnet', command: 'claude' },
    });
  });

  it('fills the local endpoint defaults', () => {
    const user = userConfigSchema.parse({ vaultDir: '.', archivist: { local: {} } });
    expect(resolveSettings(user, '/v', obsidian).archivist).toEqual({
      defaultMode: 'search',
      local: { url: 'http://127.0.0.1:8080/v1/chat/completions', model: '' },
      claude: null,
    });
  });

  it('refuses a default mode that is not configured', () => {
    expect(() => userConfigSchema.parse({ vaultDir: '.', archivist: { defaultMode: 'local' } })).toThrow(/local/);
    expect(() => userConfigSchema.parse({ vaultDir: '.', archivist: { defaultMode: 'nope' } })).toThrow();
  });
});

describe('dataDir', () => {
  it('follows TIROIR_DATA_DIR, else a folder under the home directory', () => {
    const previous = process.env.TIROIR_DATA_DIR;
    process.env.TIROIR_DATA_DIR = '/tmp/tiroir-data';
    expect(dataDir()).toBe('/tmp/tiroir-data');
    delete process.env.TIROIR_DATA_DIR;
    expect(dataDir()).toMatch(/\.local\/share\/tiroir$/);
    if (previous !== undefined) process.env.TIROIR_DATA_DIR = previous;
  });
});

describe('userConfigSchema', () => {
  it('requires the semantic search tool name, since it depends on the MCP server', () => {
    expect(() => userConfigSchema.parse({ vaultDir: '.', semanticSearch: { command: 'node' } })).toThrow();
    expect(userConfigSchema.parse({ vaultDir: '.', semanticSearch: { command: 'node', tool: 'search' } }).semanticSearch).toEqual({
      command: 'node',
      args: [],
      tool: 'search',
      queryArgument: 'query',
      limitArgument: 'limit',
    });
  });

  it('lets the tool argument names be configured', () => {
    const parsed = userConfigSchema.parse({ vaultDir: '.', semanticSearch: { command: 'node', tool: 's', queryArgument: 'q', limitArgument: 'k' } });
    expect(parsed.semanticSearch).toMatchObject({ queryArgument: 'q', limitArgument: 'k' });
  });
});

