import { mkdtempSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { setCheckbox } from './checkboxes';
import { NoteNotFoundError } from './vault-access';
import { contentVersion, NoteConflictError, readForEdit } from './writer';

let vault: string;
const file = () => join(vault, 'TODO.md');
const onDisk = () => readFileSync(file(), 'utf8');

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'kasten-checkbox-'));
  writeFileSync(file(), '---\ntags: [todo]\n---\n- [ ] one\n\t- [ ] two\n- [x] three\n');
});

describe('setCheckbox', () => {
  it('ticks the line on disk and returns the new version', async () => {
    const { version } = await readForEdit(vault, 'TODO.md');
    const saved = await setCheckbox(vault, 'TODO.md', { version, line: 2, checked: true });
    expect(onDisk()).toBe('---\ntags: [todo]\n---\n- [ ] one\n\t- [x] two\n- [x] three\n');
    expect(saved.version).toBe(contentVersion(onDisk()));
  });

  it('unticks a ticked line', async () => {
    const { version } = await readForEdit(vault, 'TODO.md');
    await setCheckbox(vault, 'TODO.md', { version, line: 3, checked: false });
    expect(onDisk()).toBe('---\ntags: [todo]\n---\n- [ ] one\n\t- [ ] two\n- [ ] three\n');
  });

  it('refuses a note changed since the page read it, and writes nothing', async () => {
    const { version } = await readForEdit(vault, 'TODO.md');
    writeFileSync(file(), 'Added in Obsidian\n- [ ] one\n');
    await expect(setCheckbox(vault, 'TODO.md', { version, line: 1, checked: true })).rejects.toBeInstanceOf(
      NoteConflictError,
    );
    expect(onDisk()).toBe('Added in Obsidian\n- [ ] one\n');
  });

  it('reports a note deleted since the page read it, and never recreates it', async () => {
    const { version } = await readForEdit(vault, 'TODO.md');
    unlinkSync(file());
    await expect(setCheckbox(vault, 'TODO.md', { version, line: 1, checked: true })).rejects.toBeInstanceOf(
      NoteNotFoundError,
    );
  });

  it('keeps a byte order mark', async () => {
    writeFileSync(file(), '﻿- [ ] one\n');
    const { version } = await readForEdit(vault, 'TODO.md');
    await setCheckbox(vault, 'TODO.md', { version, line: 1, checked: true });
    expect(readFileSync(file()).equals(Buffer.from('﻿- [x] one\n'))).toBe(true);
  });
});
