import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { captureNote, type CaptureSettings } from './capture';
import { InvalidNotePathError, NoteExistsError } from './writer';

const now = new Date(2026, 11, 11, 14, 2);
let vault: string;
let settings: CaptureSettings;

beforeEach(() => {
  vault = mkdtempSync(join(tmpdir(), 'tiroir-capture-'));
  mkdirSync(join(vault, 'Models'));
  writeFileSync(join(vault, 'Models', 'Capture.md'), '---\ncreated: {{date}} {{time}}\n---\n# {{title}}\n');
  settings = {
    vaultDir: vault,
    locale: 'en',
    captureFolder: 'Inbox',
    captureTemplate: 'Models/Capture',
    templateFormats: { dateFormat: 'YYYY-MM-DD', timeFormat: 'HH:mm' },
  };
});

describe('captureNote', () => {
  it('files the text into the capture folder after the capture template', async () => {
    expect(await captureNote(settings, { title: 'An idea?', text: 'Write it down.' }, now)).toBe('Inbox/An idea.md');
    expect(readFileSync(join(vault, 'Inbox', 'An idea.md'), 'utf8')).toBe('---\ncreated: 2026-12-11 14:02\n---\n# An idea\n\nWrite it down.');
  });

  it('files the text alone without a capture template, or when the template is missing', async () => {
    await captureNote({ ...settings, captureTemplate: null }, { title: 'Plain', text: 'Just this.' }, now);
    expect(readFileSync(join(vault, 'Inbox', 'Plain.md'), 'utf8')).toBe('Just this.');
    await captureNote({ ...settings, captureTemplate: 'Models/Gone' }, { title: 'Gone', text: 'Still filed.' }, now);
    expect(readFileSync(join(vault, 'Inbox', 'Gone.md'), 'utf8')).toBe('Still filed.');
  });

  it('files at the vault root when there is no capture folder', async () => {
    expect(await captureNote({ ...settings, captureFolder: '' }, { title: 'Root', text: 'x' }, now)).toBe('Root.md');
  });

  it('refuses a title that gives no file name, and never overwrites a note', async () => {
    await expect(captureNote(settings, { title: ' ?? ', text: 'x' }, now)).rejects.toBeInstanceOf(InvalidNotePathError);
    await captureNote(settings, { title: 'Twice', text: 'first' }, now);
    await expect(captureNote(settings, { title: 'twice', text: 'second' }, now)).rejects.toBeInstanceOf(NoteExistsError);
    expect(readFileSync(join(vault, 'Inbox', 'Twice.md'), 'utf8')).toContain('first');
  });
});
