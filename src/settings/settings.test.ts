import { openDatabase } from '@/vault-index/sqlite';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { captureNote } from '@/authoring/capture';
import { siteVault } from '@/authoring/site-vault';
import { NoDailyNotesError, openTodaysDaily } from '@/authoring/daily';
import { getDeskData } from '@/features/desk/desk-data';
import { searchResults } from '@/features/search/search-results';
import { drawerStats } from '@/vault-index/graph-queries';
import { rebuildIndex } from '@/vault-index/index-service';
import { dataDir, loadSettings } from './settings';

const now = new Date(2026, 11, 11, 9, 5);

interface Setup {
  /** The user config, written as JSON; `vaultDir` defaults to the vault next to it. A string is written as is. */
  config?: Record<string, unknown> | string;
  /** Files of the vault's `.obsidian` folder, by name; objects are written as JSON. */
  obsidian?: Record<string, unknown>;
  notes?: Record<string, string>;
}

function setup({ config = {}, obsidian, notes = {} }: Setup = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'kasten-settings-'));
  const vault = join(root, 'vault');
  mkdirSync(vault);
  for (const [name, content] of Object.entries(obsidian ?? {})) {
    const file = join(vault, '.obsidian', name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
  }
  for (const [path, body] of Object.entries(notes)) {
    mkdirSync(dirname(join(vault, path)), { recursive: true });
    writeFileSync(join(vault, path), body);
  }
  const configPath = join(root, 'config.json');
  writeFileSync(configPath, typeof config === 'string' ? config : JSON.stringify({ vaultDir: './vault', ...config }));
  return configPath;
}

const vaultOf = (configPath: string) => join(dirname(configPath), 'vault');
const todaysDaily = async (configPath: string) => (await openTodaysDaily(await loadSettings(configPath), now)).path;
const capture = async (configPath: string, text = 'x') => {
  const settings = await loadSettings(configPath);
  return captureNote({ vault: siteVault(settings.vaultDir), settings }, { title: 'Idea', text }, now);
};
const index = async (configPath: string) => {
  const db = openDatabase(':memory:');
  const settings = await loadSettings(configPath);
  return { db, settings, ...(await rebuildIndex(db, settings)) };
};

describe('where the vault is', () => {
  it('resolves a relative vault folder against the config file, not the working directory', async () => {
    const configPath = setup();
    expect((await loadSettings(configPath)).vaultDir).toBe(vaultOf(configPath));
  });

  it('reads the config named by KASTEN_CONFIG when no path is given', async () => {
    const configPath = setup({ config: { owner: 'From env' } });
    const previous = process.env.KASTEN_CONFIG;
    process.env.KASTEN_CONFIG = configPath;
    try {
      expect((await loadSettings()).owner).toBe('From env');
    } finally {
      if (previous === undefined) delete process.env.KASTEN_CONFIG;
      else process.env.KASTEN_CONFIG = previous;
    }
  });

  it('keeps what it cannot rebuild in KASTEN_DATA_DIR, else under the home directory', () => {
    const previous = process.env.KASTEN_DATA_DIR;
    try {
      process.env.KASTEN_DATA_DIR = '/tmp/kasten-data';
      expect(dataDir()).toBe('/tmp/kasten-data');
      delete process.env.KASTEN_DATA_DIR;
      expect(dataDir().startsWith(homedir())).toBe(true);
      expect(dataDir()).toMatch(/\.local\/share\/kasten$/);
    } finally {
      if (previous !== undefined) process.env.KASTEN_DATA_DIR = previous;
    }
  });
});

describe('daily notes: user config, then Obsidian, then none', () => {
  const coreDaily = { 'daily-notes.json': { folder: 'Journal', format: 'DD-MM-YYYY' } };

  it('puts the daily note where the user config says, over Obsidian', async () => {
    const configPath = setup({
      config: { daily: { folder: 'Days', pathFormat: 'YYYY/DD-MM-YYYY' } },
      obsidian: coreDaily,
    });
    expect(await todaysDaily(configPath)).toBe('Days/2026/11-12-2026.md');
  });

  it('takes the folder from Obsidian when the user config only gives a format', async () => {
    const configPath = setup({ config: { daily: { pathFormat: 'YYYY-MM-DD' } }, obsidian: coreDaily });
    expect(await todaysDaily(configPath)).toBe('Journal/2026-12-11.md');
  });

  it('accepts a daily format without any folder, at the vault root', async () => {
    expect(await todaysDaily(setup({ config: { daily: { pathFormat: 'YYYY-MM-DD' } } }))).toBe('2026-12-11.md');
  });

  it("follows Obsidian's core Daily notes settings when the user config says nothing", async () => {
    expect(await todaysDaily(setup({ obsidian: coreDaily }))).toBe('Journal/11-12-2026.md');
  });

  it('has no daily notes when neither the user config nor Obsidian sets them', async () => {
    await expect(todaysDaily(setup())).rejects.toBeInstanceOf(NoDailyNotesError);
    await expect(
      todaysDaily(setup({ obsidian: { 'core-plugins.json': { 'daily-notes': false } } })),
    ).rejects.toBeInstanceOf(NoDailyNotesError);
  });

  it('uses the core plugin defaults when Daily notes is on but was never configured', async () => {
    expect(await todaysDaily(setup({ obsidian: { 'core-plugins.json': { 'daily-notes': true } } }))).toBe(
      '2026-12-11.md',
    );
  });

  it('reads the older core-plugins.json, a list of enabled plugins', async () => {
    expect(await todaysDaily(setup({ obsidian: { 'core-plugins.json': ['file-explorer', 'daily-notes'] } }))).toBe(
      '2026-12-11.md',
    );
    await expect(todaysDaily(setup({ obsidian: { 'core-plugins.json': ['file-explorer'] } }))).rejects.toBeInstanceOf(
      NoDailyNotesError,
    );
  });

  it('lets an enabled Periodic Notes daily win over the core plugin, and ignores it when disabled', async () => {
    const periodic = (enabled: boolean) => ({
      ...coreDaily,
      'plugins/periodic-notes/data.json': { daily: { enabled, folder: 'Periodic', format: 'YYYY/MM-DD' } },
    });
    expect(await todaysDaily(setup({ obsidian: periodic(true) }))).toBe('Periodic/2026/12-11.md');
    expect(await todaysDaily(setup({ obsidian: periodic(false) }))).toBe('Journal/11-12-2026.md');
  });

  it("starts a daily note from Obsidian's daily template", async () => {
    const configPath = setup({
      obsidian: { 'daily-notes.json': { folder: 'Journal', format: 'DD-MM-YYYY', template: 'Models/Day' } },
      notes: { 'Models/Day.md': '# {{date}}\n' },
    });
    const path = await todaysDaily(configPath);
    expect(readFileSync(join(vaultOf(configPath), path), 'utf8')).toBe('# 11-12-2026\n');
  });

  it('treats an Obsidian settings file that is not JSON as absent', async () => {
    await expect(todaysDaily(setup({ obsidian: { 'daily-notes.json': '{ not json' } }))).rejects.toBeInstanceOf(
      NoDailyNotesError,
    );
  });
});

describe('captures: user config, then Obsidian, then the vault root', () => {
  const app = (newFileLocation: string) => ({ 'app.json': { newFileLocation, newFileFolderPath: 'Obsidian Inbox' } });

  it('files captures in the user config folder over the Obsidian one', async () => {
    expect(await capture(setup({ config: { captureFolder: 'Mine' }, obsidian: app('folder') }))).toBe('Mine/Idea.md');
  });

  it("files captures in Obsidian's folder for new notes when the user config says nothing", async () => {
    expect(await capture(setup({ obsidian: app('folder') }))).toBe('Obsidian Inbox/Idea.md');
  });

  it("ignores Obsidian's folder for new notes unless new notes go to that folder", async () => {
    expect(await capture(setup({ obsidian: app('current') }))).toBe('Idea.md');
    expect(await capture(setup())).toBe('Idea.md');
  });

  it("renders {{date}} and {{time}} with the formats of Obsidian's Templates plugin, else Obsidian's defaults", async () => {
    const notes = { 'Models/Capture.md': '{{date}} {{time}}' };
    const configured = setup({
      config: { captureTemplate: 'Models/Capture' },
      obsidian: { 'templates.json': { folder: 'Models', dateFormat: 'DD/MM/YYYY', timeFormat: 'HH[h]mm' } },
      notes,
    });
    await capture(configured, '');
    expect(readFileSync(join(vaultOf(configured), 'Idea.md'), 'utf8')).toBe('11/12/2026 09h05');
    const plain = setup({ config: { captureTemplate: 'Models/Capture' }, notes });
    await capture(plain, '');
    expect(readFileSync(join(vaultOf(plain), 'Idea.md'), 'utf8')).toBe('2026-12-11 09:05');
  });
});

describe('configured folders are normalised', () => {
  it('ignores leading and trailing slashes in every folder of the config', async () => {
    const configPath = setup({
      config: {
        daily: { folder: '/Days/', pathFormat: 'YYYY-MM-DD' },
        captureFolder: 'Inbox/',
        drawers: [{ label: 'Code', folder: 'Notes/Code/' }],
        shelves: [{ label: 'Next', folder: '/Writing/Next' }],
        captureTemplate: '/Models/Capture',
      },
      notes: { 'Notes/Code/CQRS.md': 'x', 'Writing/Next/Talk.md': 'x', 'Models/Capture.md': 'from the template' },
    });
    expect(await todaysDaily(configPath)).toBe('Days/2026-12-11.md');
    expect(await capture(configPath, '')).toBe('Inbox/Idea.md');
    expect(readFileSync(join(vaultOf(configPath), 'Inbox', 'Idea.md'), 'utf8')).toBe('from the template');
    const { db, settings, drawers } = await index(configPath);
    expect(drawerStats(db).find((s) => s.drawer === 'Notes/Code')?.notes).toBe(1);
    const shelf = getDeskData(db, settings, { today: now, creations: new Map(), drawers }).shelves[0];
    expect(shelf?.items.map((i) => i.path)).toEqual(['Writing/Next/Talk.md']);
  });
});

describe('templates are not notes', () => {
  it("keeps Obsidian's templates folder, the daily template and the capture template out of the index", async () => {
    const configPath = setup({
      config: { captureTemplate: 'Capture/Quick' },
      obsidian: {
        'templates.json': { folder: 'Models/' },
        'daily-notes.json': { template: 'Days/Template' },
      },
      notes: {
        'Models/Meeting.md': 'zebratemplate',
        'Days/Template.md': 'zebradaily',
        'Capture/Quick.md': 'zebracapture',
        'Capture/Kept.md': 'zebrakept',
      },
    });
    const { db, excludedNotes } = await index(configPath);
    expect(excludedNotes).toEqual(
      expect.arrayContaining(['Models/Meeting.md', 'Days/Template.md', 'Capture/Quick.md']),
    );
    expect(excludedNotes).not.toContain('Capture/Kept.md');
    expect(searchResults(db, 'zebra').map((r) => r.path)).toEqual(['Capture/Kept.md']);
  });

  it.each([
    '[Templates]',
    '[ ]',
    '[2026-12]',
    'Models [old]',
    'Models (old)',
    '{a,b}',
    '[[x]]',
    '!Models',
    '$^*?+@|"x"',
  ])('reads a templates folder named %s as a name, not as a pattern', async (folder) => {
    const configPath = setup({
      obsidian: { 'templates.json': { folder } },
      notes: {
        [`${folder}/Meeting.md`]: 'zebra',
        [`${folder}/Work/Review.md`]: 'zebra',
        'T/Kept.md': 'zebra',
        'Models o/Kept.md': 'zebra',
      },
    });
    const { db, excludedNotes } = await index(configPath);
    expect(excludedNotes).toEqual([`${folder}/Meeting.md`, `${folder}/Work/Review.md`]);
    expect(
      searchResults(db, 'zebra')
        .map((result) => result.path)
        .toSorted(),
    ).toEqual(['Models o/Kept.md', 'T/Kept.md']);
  });

  it('reads the names of the daily and the capture templates as names, not as patterns', async () => {
    const configPath = setup({
      config: { captureTemplate: 'Capture [q]' },
      obsidian: { 'daily-notes.json': { template: '!Daily' } },
      notes: { '!Daily.md': 'zebra', 'Capture [q].md': 'zebra', 'Capture q.md': 'zebra' },
    });
    const { db, excludedNotes } = await index(configPath);
    expect(excludedNotes).toEqual(['!Daily.md', 'Capture [q].md']);
    expect(searchResults(db, 'zebra').map((result) => result.path)).toEqual(['Capture q.md']);
  });

  it('keeps the notes the user config excludes out of the index too', async () => {
    const configPath = setup({
      config: { exclude: ['Private/**'] },
      notes: { 'Private/Diary.md': 'zebra', 'Public.md': 'zebra' },
    });
    const { db } = await index(configPath);
    expect(searchResults(db, 'zebra').map((r) => r.path)).toEqual(['Public.md']);
  });
});

describe('reading view', () => {
  it("follows Obsidian's Strict line breaks setting, off by default", async () => {
    expect((await loadSettings(setup({ obsidian: { 'app.json': { strictLineBreaks: true } } }))).strictLineBreaks).toBe(
      true,
    );
    expect((await loadSettings(setup({ obsidian: { 'app.json': {} } }))).strictLineBreaks).toBe(false);
    expect((await loadSettings(setup())).strictLineBreaks).toBe(false);
  });

  it("follows the Dataview plugin's DataviewJS keyword, `dataviewjs` by default (ADR 0025)", async () => {
    const plugin = (pluginSettings: unknown) => setup({ obsidian: { 'plugins/dataview/data.json': pluginSettings } });
    expect((await loadSettings(plugin({ dataviewJsKeyword: 'djs' }))).dataviewJsKeyword).toBe('djs');
    expect((await loadSettings(plugin({ dataviewJsKeyword: '' }))).dataviewJsKeyword).toBe('dataviewjs');
    expect((await loadSettings(plugin('{not json'))).dataviewJsKeyword).toBe('dataviewjs');
    expect((await loadSettings(setup())).dataviewJsKeyword).toBe('dataviewjs');
  });
});

describe('archivist modes', () => {
  it('offers search alone when no model is configured', async () => {
    const { archivist } = await loadSettings(setup());
    expect(archivist.defaultMode).toBe('search');
    expect(archivist.local).toBeNull();
    expect(archivist.claude).toBeNull();
  });

  it('offers a mode only once it has its config block, defaults filled', async () => {
    const claudeOnly = (await loadSettings(setup({ config: { archivist: { defaultMode: 'claude', claude: {} } } })))
      .archivist;
    expect(claudeOnly.defaultMode).toBe('claude');
    expect(claudeOnly.local).toBeNull();
    expect(claudeOnly.claude).toMatchObject({ command: 'claude', model: 'sonnet' });
    const localOnly = (await loadSettings(setup({ config: { archivist: { local: {} } } }))).archivist;
    expect(localOnly.defaultMode).toBe('search');
    expect(localOnly.claude).toBeNull();
    expect(localOnly.local?.url).toBe('http://127.0.0.1:8080/v1/chat/completions');
  });

  it('refuses a default mode that is not configured, naming it', async () => {
    await expect(loadSettings(setup({ config: { archivist: { defaultMode: 'local' } } }))).rejects.toThrow(/local/);
    await expect(loadSettings(setup({ config: { archivist: { defaultMode: 'nope' } } }))).rejects.toThrow(
      /defaultMode/,
    );
  });
});

describe('project columns', () => {
  it('refuses a column whose name is only spaces, which would leave a board without its columns', async () => {
    await expect(loadSettings(setup({ config: { projects: { columns: ['To do', '  '] } } }))).rejects.toThrow(
      /columns/,
    );
  });

  it('refuses more than ten columns, as a project note may not name more', async () => {
    const columns = Array.from({ length: 11 }, (_, at) => `C${at + 1}`);
    await expect(loadSettings(setup({ config: { projects: { columns } } }))).rejects.toThrow(/columns/);
  });
});

describe('pinned projects', () => {
  it('pins none unless configured', async () => {
    expect((await loadSettings(setup())).projects.pinned).toEqual([]);
  });

  it('reads each tab as its label and its folder, normalised', async () => {
    const config = { projects: { pinned: [{ label: 'Job search', folder: '/Routines/Offers/' }] } };
    expect((await loadSettings(setup({ config }))).projects.pinned).toEqual([
      { label: 'Job search', folder: 'Routines/Offers' },
    ]);
  });

  it.each([
    ['view', 'history'],
    ['followUp', { Applied: 7 }],
    ['colors', { Rejected: 'red' }],
  ])('refuses %s on a tab, which its project note holds now (ADR 0021)', async (key, value) => {
    const config = { projects: { pinned: [{ label: 'Jobs', folder: 'Jobs', [key]: value }] } };
    await expect(loadSettings(setup({ config }))).rejects.toThrow(new RegExp(`${key}.*project note`));
  });

  it('refuses a tab without a folder', async () => {
    await expect(
      loadSettings(setup({ config: { projects: { pinned: [{ label: 'Jobs', folder: '/' }] } } })),
    ).rejects.toThrow(/folder/);
  });

  it('refuses a folder the index never reads: hidden, or with `.` or `..` segments', async () => {
    for (const folder of ['.private/Offers', 'Notes/.hidden', 'Real/../Real/Offers', 'Real/./Offers', 'A//B']) {
      await expect(
        loadSettings(setup({ config: { projects: { pinned: [{ label: 'Jobs', folder }] } } })),
        folder,
      ).rejects.toThrow(/folder/);
    }
  });

  it('writes the folder composed (NFC), as the index writes paths', async () => {
    const config = { projects: { pinned: [{ label: 'Jobs', folder: 'Candidatures/Repérées'.normalize('NFD') }] } };
    expect((await loadSettings(setup({ config }))).projects.pinned[0]?.folder).toBe(
      'Candidatures/Repérées'.normalize('NFC'),
    );
  });
});

describe('plugins (ADR 0031)', () => {
  const HASH = 'a'.repeat(64);

  it('activates none unless configured', async () => {
    expect((await loadSettings(setup())).plugins).toEqual([]);
  });

  it('reads each activated plugin by its id, its folder normalised, its settings empty by default', async () => {
    const config = { plugins: { 'job-search': { tabLabel: 'Jobs', folder: '/Jobs/Offers/', hash: HASH } } };
    expect((await loadSettings(setup({ config }))).plugins).toEqual([
      { id: 'job-search', tabLabel: 'Jobs', folder: 'Jobs/Offers', hash: HASH, settings: {} },
    ]);
  });

  it.each([
    ['an id that names no plugin folder', { '../x': { tabLabel: 'Jobs', folder: 'Jobs', hash: HASH } }, /plugins/],
    ['a folder the index never reads', { x: { tabLabel: 'Jobs', folder: '.private', hash: HASH } }, /folder/],
    ['a plugin without the hash it was activated with', { x: { tabLabel: 'Jobs', folder: 'Jobs' } }, /hash/],
    ['a tab without a label', { x: { tabLabel: ' ', folder: 'Jobs', hash: HASH } }, /tabLabel/],
  ])('refuses %s', async (_, plugins, error) => {
    await expect(loadSettings(setup({ config: { plugins } }))).rejects.toThrow(error);
  });

  it('refuses a plugin registry Kasten would never fetch from (ADR 0033)', async () => {
    await expect(loadSettings(setup({ config: { pluginRegistry: 'plugins.json' } }))).rejects.toThrow(/pluginRegistry/);
    await expect(
      loadSettings(setup({ config: { pluginRegistry: 'http://my-nas.local/plugins.json' } })),
    ).rejects.toThrow(/pluginRegistry/);
    await expect(
      loadSettings(setup({ config: { pluginRegistry: 'https://example.com/plugins.json' } })),
    ).resolves.toBeDefined();
    await expect(
      loadSettings(setup({ config: { pluginRegistry: 'http://127.0.0.1:3101/plugins.json' } })),
    ).resolves.toBeDefined();
  });
});

describe('header tabs (ADR 0032)', () => {
  it('orders and hides none unless configured', async () => {
    expect((await loadSettings(setup())).tabs).toEqual({ order: [], hidden: [] });
  });

  it('reads the order and the hidden tabs as written, ids of tabs gone included', async () => {
    const tabs = { order: ['plugin:old', 'projects', 'desk'], hidden: ['pinned:Gone'] };
    expect((await loadSettings(setup({ config: { tabs } }))).tabs).toEqual(tabs);
  });

  it('fills in the half the config leaves out, and ignores a key of a later version', async () => {
    expect((await loadSettings(setup({ config: { tabs: { hidden: ['desk'], width: 3 } } }))).tabs).toEqual({
      order: [],
      hidden: ['desk'],
    });
  });

  it('refuses an order that is not a list of ids, naming the key', async () => {
    await expect(loadSettings(setup({ config: { tabs: { order: 'desk' } } }))).rejects.toThrow(/tabs/);
  });
});

describe('semantic search', () => {
  it('requires the name of the MCP tool that searches, since it depends on the server', async () => {
    await expect(loadSettings(setup({ config: { semanticSearch: { command: 'node' } } }))).rejects.toThrow(/tool/);
  });

  it('asks the tool for `query` and `limit` unless the config names its arguments', async () => {
    const plain = (await loadSettings(setup({ config: { semanticSearch: { command: 'node', tool: 'search' } } })))
      .semanticSearch;
    expect(plain).toMatchObject({ tool: 'search', args: [], queryArgument: 'query', limitArgument: 'limit' });
    const named = (
      await loadSettings(
        setup({ config: { semanticSearch: { command: 'node', tool: 's', queryArgument: 'q', limitArgument: 'k' } } }),
      )
    ).semanticSearch;
    expect(named).toMatchObject({ queryArgument: 'q', limitArgument: 'k' });
  });

  it('has no semantic search unless configured', async () => {
    expect((await loadSettings(setup())).semanticSearch).toBeNull();
  });
});

describe('a broken config', () => {
  it('names the config file and says it is not valid JSON', async () => {
    const configPath = setup({ config: '{ "vaultDir": ' });
    const error: Error = await loadSettings(configPath).catch((e) => e);
    expect(error.message).toContain(configPath);
    expect(error.message).toMatch(/JSON/);
  });

  it('names the config file and the field that is wrong, in plain text', async () => {
    const configPath = setup({ config: '{ "vaultDir": 3 }' });
    const error: Error = await loadSettings(configPath).catch((e) => e);
    expect(error.message).toContain(configPath);
    expect(error.message).toMatch(/vaultDir/);
    expect(error.message).not.toContain('"code"');
  });

  it('names the config file when it does not exist', async () => {
    await expect(loadSettings('/nonexistent/kasten/config.json')).rejects.toThrow('/nonexistent/kasten/config.json');
  });
});

describe('the date format of the vault (ADR 0048)', () => {
  it('is the one the config names, none otherwise, which leaves it to the notes', async () => {
    expect((await loadSettings(setup({ config: { dateFormat: ' DD-MM-YYYY ' } }))).dateFormat).toBe('DD-MM-YYYY');
    expect((await loadSettings(setup())).dateFormat).toBeNull();
  });

  it('is refused when it does not write one day, with the reason', async () => {
    for (const dateFormat of ['', 'MM-YYYY', 'JJ-MM-AAAA', 'DD-MM-YYYY HH:mm'])
      await expect(loadSettings(setup({ config: { dateFormat } }))).rejects.toThrow(
        /dateFormat must write a whole day/,
      );
  });
});

describe('a config written by another version (ADR 0030)', () => {
  it('loads with the keys this version does not know left alone, at the top and inside a block', async () => {
    const configPath = setup({
      config: { locale: 'en', reminders: { every: 'day' }, projects: { columns: ['Todo', 'Done'], swimlanes: true } },
    });
    const settings = await loadSettings(configPath);
    expect(settings.projects.columns).toEqual(['Todo', 'Done']);
    expect(settings).not.toHaveProperty('reminders');
  });
});

describe('archivist options', () => {
  const dir = mkdtempSync(join(tmpdir(), 'kasten-archivist-options-'));
  mkdirSync(join(dir, 'vault'));
  const local = { url: 'http://127.0.0.1:11434/v1/chat/completions', model: 'qwen' };
  const load = async (archivist: object) => {
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ vaultDir: './vault', archivist }));
    return (await loadSettings(join(dir, 'config.json'))).archivist;
  };

  it('parses extra request fields for the local endpoint, none by default, and refuses anything but an object', async () => {
    expect((await load({ local }))?.local?.options).toEqual({});
    expect((await load({ local: { ...local, options: { reasoning_effort: 'none' } } }))?.local?.options).toEqual({
      reasoning_effort: 'none',
    });
    await expect(load({ local: { ...local, options: [] } })).rejects.toThrow();
  });

  it('parses instructions added to the system prompt, none by default', async () => {
    expect((await load({ local }))?.instructions).toBe('');
    expect((await load({ local, instructions: 'Tutoie-moi.' }))?.instructions).toBe('Tutoie-moi.');
  });
});

describe('projects', () => {
  it('has no task template and places tasks by `start` and `due` unless the config says otherwise', async () => {
    const settings = await loadSettings(setup());
    expect(settings.projects).toEqual({
      folder: null,
      columns: null,
      template: null,
      templateMode: 'merged',
      timeline: { start: 'start', end: 'due' },
      tasksFolder: 'Tasks',
      pinned: [],
    });
  });

  it('uses one template for every task when the config asks for it, and refuses a mode it does not know (ADR 0022)', async () => {
    expect(
      (await loadSettings(setup({ config: { projects: { templateMode: 'single' } } }))).projects.templateMode,
    ).toBe('single');
    await expect(loadSettings(setup({ config: { projects: { templateMode: 'both' } } }))).rejects.toThrow(
      /templateMode/,
    );
  });

  it('puts new tasks into a folder named in the language of the vault, the one the config names, or the project itself', async () => {
    expect((await loadSettings(setup({ config: { locale: 'fr' } }))).projects.tasksFolder).toBe('Tâches');
    expect(
      (await loadSettings(setup({ config: { projects: { tasksFolder: '/Work/Todo/' } } }))).projects.tasksFolder,
    ).toBe('Work/Todo');
    expect((await loadSettings(setup({ config: { projects: { tasksFolder: '' } } }))).projects.tasksFolder).toBe('');
    await expect(loadSettings(setup({ config: { projects: { tasksFolder: '../Elsewhere' } } }))).rejects.toThrow(
      /tasksFolder/,
    );
    await expect(loadSettings(setup({ config: { projects: { tasksFolder: '.hidden' } } }))).rejects.toThrow(
      /tasksFolder/,
    );
  });

  it('reads the task template and the names of the date properties from the config, folders normalised', async () => {
    const settings = await loadSettings(
      setup({ config: { projects: { template: '/Models/Task/', timeline: { start: 'begin', end: 'deadline' } } } }),
    );
    expect(settings.projects.template).toBe('Models/Task');
    expect(settings.projects.timeline).toEqual({ start: 'begin', end: 'deadline' });
    expect(
      (await loadSettings(setup({ config: { projects: { timeline: { end: 'deadline' } } } }))).projects.timeline,
    ).toEqual({ start: 'start', end: 'deadline' });
  });

  it("knows Obsidian's templates folder, where a new task template goes", async () => {
    expect(
      (await loadSettings(setup({ obsidian: { 'templates.json': { folder: '/Models/' } } }))).templatesFolder,
    ).toBe('Models');
    expect((await loadSettings(setup())).templatesFolder).toBeNull();
  });

  it('keeps the general task template in the index, a note of the vault like any other (ADR 0022)', async () => {
    const configPath = setup({
      config: { projects: { template: 'Models/Task' } },
      notes: { 'Models/Task.md': 'zebratemplate', 'Models/Kept.md': 'zebrakept' },
    });
    const { db, excludedNotes } = await index(configPath);
    expect(excludedNotes).not.toContain('Models/Task.md');
    expect(searchResults(db, 'zebra').map((result) => result.path)).toEqual(
      expect.arrayContaining(['Models/Task.md', 'Models/Kept.md']),
    );
  });
});
