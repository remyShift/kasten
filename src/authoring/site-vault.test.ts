import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { tempVault } from '@/testing/temp-vault';
import { siteVault } from './site-vault';
import {
  InvalidNotePathError,
  NoteEncodingError,
  NoteExistsError,
  NoteNotFoundError,
  type NoteEditingAccess,
} from './vault-access';

const NOTE = 'Projects/Site/Plan.md';
const LATIN_1 = Buffer.from([0x63, 0x61, 0x66, 0xe9]);
let dir: string;
let vault: NoteEditingAccess;
const onDisk = (path: string) => readFileSync(join(dir, path), 'utf8');

beforeEach(() => {
  dir = tempVault({ [NOTE]: 'Body' });
  vault = siteVault(dir);
});

describe('changing a note', () => {
  it('writes what the change makes of the note as it is on disk', async () => {
    await vault.changeNote(NOTE, (text) => `${text}, edited`);
    expect(onDisk(NOTE)).toBe('Body, edited');
  });

  it('gives the text without its byte order mark, and keeps the mark on disk', async () => {
    writeFileSync(join(dir, NOTE), '\uFEFFBody');
    await vault.changeNote(NOTE, (text) => `<${text}>`);
    expect(onDisk(NOTE)).toBe('\uFEFF<Body>');
  });

  it('writes nothing when the change fails, and throws that very error', async () => {
    const refusal = new Error('refused');
    const change = () => {
      throw refusal;
    };
    await expect(vault.changeNote(NOTE, change)).rejects.toBe(refusal);
    expect(onDisk(NOTE)).toBe('Body');
  });

  it('leaves the file alone when the change gives the same text', async () => {
    const before = statSync(join(dir, NOTE));
    await vault.changeNote(NOTE, (text) => text);
    const after = statSync(join(dir, NOTE));
    expect([after.ino, after.mtimeMs]).toEqual([before.ino, before.mtimeMs]);
  });

  it('starts again from what the note became when it changed meanwhile', async () => {
    const seen: string[] = [];
    await vault.changeNote(NOTE, (text) => {
      if (seen.length === 0) writeFileSync(join(dir, NOTE), 'From Obsidian');
      seen.push(text);
      return `${text}, edited`;
    });
    expect(seen).toEqual(['Body', 'From Obsidian']);
    expect(onDisk(NOTE)).toBe('From Obsidian, edited');
  });

  it('refuses a note that is not UTF-8, is gone or is outside the vault', async () => {
    writeFileSync(join(dir, 'Latin.md'), LATIN_1);
    const change = () => 'x';
    await expect(vault.changeNote('Latin.md', change)).rejects.toBeInstanceOf(NoteEncodingError);
    await expect(vault.changeNote('Gone.md', change)).rejects.toBeInstanceOf(NoteNotFoundError);
    await expect(vault.changeNote('../Plan.md', change)).rejects.toBeInstanceOf(InvalidNotePathError);
    expect(readFileSync(join(dir, 'Latin.md'))).toEqual(LATIN_1);
  });
});

describe('reading a note', () => {
  it('gives its text without its byte order mark, null when there is none or it is outside the vault', async () => {
    writeFileSync(join(dir, NOTE), '\uFEFFBody');
    expect(await vault.readNote(NOTE)).toBe('Body');
    expect(await vault.readNote('Gone.md')).toBeNull();
    expect(await vault.readNote('../Plan.md')).toBeNull();
  });
});

describe('reading a note to edit it', () => {
  it('gives the text a change would be given, without its byte order mark', async () => {
    writeFileSync(join(dir, NOTE), '\uFEFFBody');
    expect(await vault.readForEdit(NOTE)).toBe('Body');
  });

  it('refuses a note that is not UTF-8, is gone or is outside the vault, as a change does', async () => {
    writeFileSync(join(dir, 'Latin.md'), LATIN_1);
    await expect(vault.readForEdit('Latin.md')).rejects.toBeInstanceOf(NoteEncodingError);
    await expect(vault.readForEdit('Gone.md')).rejects.toBeInstanceOf(NoteNotFoundError);
    await expect(vault.readForEdit('../Plan.md')).rejects.toBeInstanceOf(InvalidNotePathError);
  });
});

describe('creating a file', () => {
  it('creates its folders, keeps the case of those already there and gives the path written to', async () => {
    expect(await vault.createNote('projects/site/Tasks/Ship.md', 'Text')).toBe('Projects/Site/Tasks/Ship.md');
    expect(await vault.createBase('Projects/Site/Site.base', 'views: []\n')).toBe('Projects/Site/Site.base');
    expect(onDisk('Projects/Site/Tasks/Ship.md')).toBe('Text');
    expect(onDisk('Projects/Site/Site.base')).toBe('views: []\n');
  });

  it('never goes over a file, whatever the case of its name', async () => {
    await expect(vault.createNote('Projects/Site/plan.md', 'x')).rejects.toBeInstanceOf(NoteExistsError);
    expect(onDisk(NOTE)).toBe('Body');
  });

  it('creates no other kind of file', async () => {
    await expect(vault.createNote('Projects/Site/Site.base', 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
    await expect(vault.createBase('Projects/Site/Ship.md', 'x')).rejects.toBeInstanceOf(InvalidNotePathError);
    expect(existsSync(join(dir, 'Projects/Site/Ship.md'))).toBe(false);
  });
});

describe('finding a path', () => {
  it('finds a note or a folder whatever the case, as the vault spells it', async () => {
    expect(await vault.findPath('projects/SITE/plan.md')).toBe(NOTE);
    expect(await vault.findPath('projects/site')).toBe('Projects/Site');
    expect(await vault.findPath('Projects/Other')).toBeNull();
  });
});
