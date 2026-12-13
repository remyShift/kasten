import { describe, expect, it } from 'vitest';
import {
  issuesAt,
  issuesExactlyAt,
  linesOf,
  parseJsonObject,
  valueAt,
  withoutNewEmptyObjects,
  withValueAt,
} from './config-fields';

const config = {
  vaultDir: './vault',
  projects: { tasksFolder: 'Tâches', timeline: { start: 'start' } },
  owner: 'Rémy',
};

describe('a value of the config, by its dotted key', () => {
  it('is read through nested objects, and is undefined when a step is missing', () => {
    expect(valueAt(config, 'projects.timeline.start')).toBe('start');
    expect(valueAt(config, 'archivist.claude.model')).toBeUndefined();
    expect(valueAt(config, 'owner.length')).toBeUndefined();
  });

  it('is replaced in a copy, the key keeping its place', () => {
    const next = withValueAt(config, 'projects.tasksFolder', 'Tasks');
    expect(next.projects).toEqual({ tasksFolder: 'Tasks', timeline: { start: 'start' } });
    expect(Object.keys(next)).toEqual(['vaultDir', 'projects', 'owner']);
    expect(config.projects.tasksFolder).toBe('Tâches');
  });

  it('is added at the end, creating the objects it sits in', () => {
    const next = withValueAt(config, 'archivist.claude.model', 'opus');
    expect(next.archivist).toEqual({ claude: { model: 'opus' } });
    expect(Object.keys(next)).toEqual(['vaultDir', 'projects', 'owner', 'archivist']);
  });

  it('is removed when set to undefined, so the default applies again', () => {
    const next = withValueAt(config, 'owner', undefined);
    expect(next).not.toHaveProperty('owner');
    expect(withValueAt(config, 'projects.timeline.start', undefined).projects).toEqual({
      tasksFolder: 'Tâches',
      timeline: {},
    });
  });
});

describe('the issues of a field', () => {
  const issues = [
    { path: ['projects', 'columns', 1], message: 'Too small' },
    { path: ['projects', 'tasksFolder'], message: 'Hidden folder' },
    { path: ['projects', 'columnsExtra'], message: 'Unrelated' },
  ];

  it('are those at its key or under it', () => {
    expect(issuesAt(issues, 'projects.columns')).toEqual(['Too small']);
    expect(issuesAt(issues, 'projects.tasksFolder')).toEqual(['Hidden folder']);
    expect(issuesAt(issues, 'owner')).toEqual([]);
  });

  it('are only those at its very key when asked so, for a list or an item above its own fields', () => {
    const atList = [...issues, { path: ['projects', 'columns'], message: 'Too few' }];
    expect(issuesExactlyAt(atList, 'projects.columns')).toEqual(['Too few']);
    expect(issuesExactlyAt(atList, 'projects.columns.1')).toEqual(['Too small']);
  });
});

describe('a list typed one item per line', () => {
  it('keeps the lines with text, trimmed, and is undefined when there is none', () => {
    expect(linesOf(' To do \n\nDone\n')).toEqual(['To do', 'Done']);
    expect(linesOf(' \n ')).toBeUndefined();
  });
});

describe('a JSON object typed in a field', () => {
  it('is parsed, empty text meaning no object, anything else refused', () => {
    expect(parseJsonObject('{ "reasoning_effort": "none" }')).toEqual({
      ok: true,
      value: { reasoning_effort: 'none' },
    });
    expect(parseJsonObject('  ')).toEqual({ ok: true, value: undefined });
    expect(parseJsonObject('[1]')).toEqual({ ok: false });
    expect(parseJsonObject('{ nope')).toEqual({ ok: false });
  });
});

describe('the objects a save leaves empty', () => {
  it('leave the config when the file did not have them, nested ones first', () => {
    const typed = { vaultDir: './vault', archivist: { claude: {} }, daily: {} };
    expect(withoutNewEmptyObjects(typed, { vaultDir: './vault', daily: {} }, [])).toEqual({
      vaultDir: './vault',
      daily: {},
    });
  });

  it('stay when the file had them, or when they are kept on purpose', () => {
    const typed = { archivist: { defaultMode: 'claude', claude: {}, local: {} } };
    expect(withoutNewEmptyObjects(typed, { archivist: { local: {} } }, ['archivist.claude'])).toEqual(typed);
  });

  it('leave lists and other values alone', () => {
    const typed = { exclude: [], owner: '' };
    expect(withoutNewEmptyObjects(typed, {}, [])).toEqual(typed);
  });
});
