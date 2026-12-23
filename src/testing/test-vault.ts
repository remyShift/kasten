import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { VaultSettings } from '@/settings/settings';

export function testVault(): VaultSettings {
  const vaultDir = mkdtempSync(join(tmpdir(), 'kasten-route-'));
  mkdirSync(join(vaultDir, 'Inbox'));
  mkdirSync(join(vaultDir, 'Templates'));
  writeFileSync(join(vaultDir, 'Inbox', 'Note.md'), 'On disk');
  writeFileSync(join(vaultDir, 'Templates', 'Capture.md'), '#capture\n');
  writeFileSync(join(vaultDir, 'Templates', 'Day.md'), '# {{date}}\n');
  return {
    vaultDir,
    owner: '',
    locale: 'en',
    drawers: 'auto',
    exclude: [],
    daily: { folder: 'Journal', pathFormat: 'YYYY/DD-MM-YYYY', locale: 'en' },
    dailyTemplate: 'Templates/Day',
    templatesFolder: 'Templates',
    captureFolder: 'Inbox',
    captureTemplate: 'Templates/Capture',
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
    dateFormat: null,
    templatesDateFormat: null,
    shelves: [],
    activity: 'mtime',
    semanticSearch: null,
    strictLineBreaks: false,
    dataviewJsKeyword: 'dataviewjs',
    archivist: { defaultMode: 'search', local: null, claude: null, instructions: '' },
    projects: {
      folder: null,
      columns: null,
      template: null,
      templateMode: 'merged',
      timeline: { start: 'start', end: 'due' },
      tasksFolder: 'Tasks',
      pinned: [],
    },
    plugins: [],
    tabs: { order: [], hidden: [] },
  };
}
