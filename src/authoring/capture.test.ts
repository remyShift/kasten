import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { captureNote, type CaptureSettings } from './capture';
import { siteVault } from './site-vault';
import { InvalidNotePathError, NoteExistsError } from './vault-access';

const now = new Date(2026, 11, 11, 14, 2);
let vault: string;
let settings: CaptureSettings;

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'kasten-capture-'));
  mkdirSync(join(vault, 'Models'));
  writeFileSync(join(vault, 'Models', 'Capture.md'), '---\ncreated: {{date}} {{time}}\n---\n# {{title}}\n');
  settings = {
    locale: 'en',
    captureFolder: 'Inbox',
    captureTemplate: 'Models/Capture',
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
  };
});

const over = (given: CaptureSettings) => ({ vault: siteVault(vault), settings: given });

describe('captureNote', () => {
  it('files the text into the capture folder after the capture template', async () => {
    expect(await captureNote(over(settings), { title: 'An idea?', text: 'Write it down.' }, now)).toBe(
      'Inbox/An idea.md',
    );
    expect(readFileSync(join(vault, 'Inbox', 'An idea.md'), 'utf8')).toBe(
      '---\ncreated: 2026-12-11 14:02\n---\n# An idea\n\nWrite it down.',
    );
  });

  it('files the text alone without a capture template, or when the template is missing', async () => {
    await captureNote(over({ ...settings, captureTemplate: null }), { title: 'Plain', text: 'Just this.' }, now);
    expect(readFileSync(join(vault, 'Inbox', 'Plain.md'), 'utf8')).toBe('Just this.');
    await captureNote(
      over({ ...settings, captureTemplate: 'Models/Gone' }),
      { title: 'Gone', text: 'Still filed.' },
      now,
    );
    expect(readFileSync(join(vault, 'Inbox', 'Gone.md'), 'utf8')).toBe('Still filed.');
  });

  it('files at the vault root when there is no capture folder', async () => {
    expect(await captureNote(over({ ...settings, captureFolder: '' }), { title: 'Root', text: 'x' }, now)).toBe(
      'Root.md',
    );
  });

  it('refuses a title that gives no file name, and never overwrites a note', async () => {
    await expect(captureNote(over(settings), { title: ' ?? ', text: 'x' }, now)).rejects.toBeInstanceOf(
      InvalidNotePathError,
    );
    await captureNote(over(settings), { title: 'Twice', text: 'first' }, now);
    await expect(captureNote(over(settings), { title: 'twice', text: 'second' }, now)).rejects.toBeInstanceOf(
      NoteExistsError,
    );
    expect(readFileSync(join(vault, 'Inbox', 'Twice.md'), 'utf8')).toContain('first');
  });
});

describe('a capture after its template', () => {
  const template = (body: string) => writeFileSync(join(vault, 'Models', 'Capture.md'), body);
  const filed = (name: string) => readFileSync(join(vault, 'Inbox', name), 'utf8');

  it('puts the text after the template, one blank line between them whatever the template ends with', async () => {
    template('---\ntype: fleeting\n---\n\n\n');
    await captureNote(over(settings), { title: 'Spaced', text: 'My text' }, now);
    expect(filed('Spaced.md')).toBe('---\ntype: fleeting\n---\n\nMy text');
  });

  it('files the template alone when the text is empty or blank', async () => {
    template('# {{title}}\n');
    await captureNote(over(settings), { title: 'Empty', text: '' }, now);
    expect(filed('Empty.md')).toBe('# Empty\n');
    await captureNote(over(settings), { title: 'Blank', text: '  \n ' }, now);
    expect(filed('Blank.md')).toBe('# Blank\n');
  });

  it('reads the template with or without .md in its configured path', async () => {
    template('From the template');
    await captureNote(
      over({ ...settings, captureTemplate: 'Models/Capture.md' }),
      { title: 'With extension', text: '' },
      now,
    );
    expect(filed('With extension.md')).toBe('From the template');
  });

  it('never uses a template outside the vault or in a hidden folder', async () => {
    const outside = join(dirname(vault), `${vault.split('/').pop()}-outside.md`);
    writeFileSync(outside, 'outside template');
    mkdirSync(join(vault, '.obsidian'));
    writeFileSync(join(vault, '.obsidian', 'app.md'), 'hidden template');
    await captureNote(
      over({ ...settings, captureTemplate: `../${vault.split('/').pop()}-outside` }),
      { title: 'Out', text: 'Mine.' },
      now,
    );
    expect(filed('Out.md')).toBe('Mine.');
    await captureNote(over({ ...settings, captureTemplate: '.obsidian/app' }), { title: 'Hidden', text: 'Mine.' }, now);
    expect(filed('Hidden.md')).toBe('Mine.');
  });
});

describe('the file name of a capture', () => {
  const nameOf = async (title: string) =>
    (await captureNote(over(settings), { title, text: 'x' }, now)).replace(/^Inbox\//, '');

  it('drops the characters Obsidian refuses in file names, and keeps accents and case', async () => {
    expect(await nameOf('Qu\'est-ce que CQRS ? [notes] #ddd a/b\\c:d*e"f<g>h|i^j')).toBe(
      "Qu'est-ce que CQRS notes ddd abcdefghij.md",
    );
    expect(await nameOf('Café à Séoul')).toBe('Café à Séoul.md');
  });

  it('drops control characters and squeezes spaces', async () => {
    expect(await nameOf('a\u0000b\u001fc\u007f  and\t  d')).toBe('abc and d.md');
  });

  it('does not double the extension of a title that ends with .md', async () => {
    expect(await nameOf('Foo.md')).toBe('Foo.md');
    expect(await nameOf('Bar.MD')).toBe('Bar.md');
  });

  it('never makes a hidden file', async () => {
    expect(await nameOf('...Notes')).toBe('Notes.md');
  });

  it('fits a long title in a file name the disk accepts, cutting between characters', async () => {
    for (const char of ['é', '한', '😀']) {
      const name = await nameOf(char.repeat(300));
      expect(Buffer.byteLength(name, 'utf8')).toBeLessThanOrEqual(255);
      expect(Buffer.byteLength(name, 'utf8')).toBeGreaterThan(230);
      expect([...name.replace(/\.md$/, '')].every((c) => c === char)).toBe(true);
    }
    expect(readdirSync(join(vault, 'Inbox'))).toHaveLength(3);
  });
});
