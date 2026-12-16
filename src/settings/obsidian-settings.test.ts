import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readObsidianSettings, readTrashOption } from './obsidian-settings';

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
