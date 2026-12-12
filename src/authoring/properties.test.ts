import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readProperties } from '@/vault-index/frontmatter';
import { PropertyConflictError, setProperties, updateTask } from './properties';
import { NoteNotFoundError } from './writer';

describe('setProperties', () => {
  it('replaces one property and leaves every other byte as it was', () => {
    const raw = '---\ntitle:   kept   as is\nstatus: Todo # a comment\ntags: [a, b]\n---\nBody\n';
    expect(setProperties(raw, { status: 'Done' })).toBe('---\ntitle:   kept   as is\nstatus: Done\ntags: [a, b]\n---\nBody\n');
  });

  it('replaces a list written over several lines, and writes lists the way Obsidian does', () => {
    const raw = '---\ntags:\n  - a\n  - b\nstatus: Todo\n---\nBody';
    expect(setProperties(raw, { tags: ['c'] })).toBe('---\ntags:\n  - c\nstatus: Todo\n---\nBody');
  });

  it('adds a missing property at the end of the frontmatter', () => {
    expect(setProperties('---\nstatus: Todo\n---\nBody', { priority: 'high' })).toBe('---\nstatus: Todo\npriority: high\n---\nBody');
  });

  it('starts a frontmatter when the note has none', () => {
    expect(setProperties('Body', { status: 'Todo' })).toBe('---\nstatus: Todo\n---\nBody');
    expect(setProperties('', { status: 'Todo' })).toBe('---\nstatus: Todo\n---\n');
  });

  it('removes a property set to null', () => {
    expect(setProperties('---\nstatus: Todo\nowner:\n  - me\n---\nBody', { owner: null })).toBe('---\nstatus: Todo\n---\nBody');
  });

  it('quotes a text YAML would read as something else', () => {
    const raw = setProperties('---\n---\n', { parent: '[[Ship v1]]', note: 'a: b', size: '3', flag: 'true', empty: '', date: '2026-12-24', plain: 'Ship it' });
    expect(raw).toBe('---\nparent: "[[Ship v1]]"\nnote: "a: b"\nsize: "3"\nflag: "true"\nempty: ""\ndate: 2026-12-24\nplain: Ship it\n---\n');
    expect(readProperties(raw)).toMatchObject({ parent: '[[Ship v1]]', note: 'a: b', size: '3', flag: 'true', date: '2026-12-24', plain: 'Ship it' });
  });

  it('writes numbers and checkboxes as such', () => {
    expect(setProperties('---\n---\n', { size: 3, done: false })).toBe('---\nsize: 3\ndone: false\n---\n');
  });

  it("keeps the note's Windows line breaks and byte order mark", () => {
    expect(setProperties('﻿---\r\nstatus: Todo\r\n---\r\nBody', { status: 'Done', size: 1 })).toBe('﻿---\r\nstatus: Done\r\nsize: 1\r\n---\r\nBody');
  });
});

describe('updateTask', () => {
  let vault: string;
  const today = new Date(2026, 11, 12, 10);
  const read = () => readFileSync(join(vault, 'Projects', 'Site', 'Plan.md'), 'utf8');
  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), 'kasten-task-'));
    mkdirSync(join(vault, 'Projects', 'Site'), { recursive: true });
    writeFileSync(join(vault, 'Projects', 'Site', 'Plan.md'), '---\nstatus: To do\npriority: low\n---\nBody');
  });

  it('sets properties when they still hold the values the user saw', async () => {
    await updateTask(vault, 'Projects/Site/Plan.md', { set: { priority: 'high' }, expect: { priority: 'low' } }, today);
    expect(read()).toBe('---\nstatus: To do\npriority: high\n---\nBody');
  });

  it('dates a status change in the history, oldest first', async () => {
    await updateTask(vault, 'Projects/Site/Plan.md', { set: { status: 'In progress' }, expect: { status: 'To do' } }, today);
    await updateTask(vault, 'Projects/Site/Plan.md', { set: { status: 'Done' }, expect: { status: 'In progress' } }, new Date(2026, 11, 14));
    expect(readProperties(read())).toMatchObject({ status: 'Done', history: ['2026-12-12 In progress', '2026-12-14 Done'] });
  });

  it('does not date a status set to the one it already has', async () => {
    await updateTask(vault, 'Projects/Site/Plan.md', { set: { status: 'To do' }, expect: {} }, today);
    expect(readProperties(read()).history).toBeUndefined();
  });

  it('refuses when a property changed since the user saw it, and gives the properties as they are now', async () => {
    writeFileSync(join(vault, 'Projects', 'Site', 'Plan.md'), '---\nstatus: Done\npriority: low\n---\nBody');
    const error = await updateTask(vault, 'Projects/Site/Plan.md', { set: { status: 'In progress' }, expect: { status: 'To do' } }, today).catch((e) => e);
    expect(error).toBeInstanceOf(PropertyConflictError);
    expect(error.current).toEqual({ status: 'Done', priority: 'low' });
    expect(read()).toBe('---\nstatus: Done\npriority: low\n---\nBody');
  });

  it('treats a property expected empty as one the note does not have', async () => {
    await updateTask(vault, 'Projects/Site/Plan.md', { set: { owner: 'me' }, expect: { owner: null } }, today);
    expect(readProperties(read()).owner).toBe('me');
  });

  it('says when the task is gone', async () => {
    await expect(updateTask(vault, 'Projects/Site/Gone.md', { set: { status: 'Done' }, expect: {} }, today)).rejects.toBeInstanceOf(NoteNotFoundError);
  });
});
