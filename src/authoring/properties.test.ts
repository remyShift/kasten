import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readProperties } from '@/vault-index/frontmatter';
import { bodyChange } from './body-change';
import { bodyVersion } from './body-version';
import {
  appendListItem,
  BodyConflictError,
  BodyReadsAsPropertiesError,
  bodyOf,
  PropertyConflictError,
  PropertyWriteError,
  setProperties,
  UnexpectedChangeError,
  UnreadablePropertiesError,
  updateTask,
  withBody,
} from './properties';
import { siteVault } from './site-vault';
import { NoteNotFoundError } from './vault-access';

describe('setProperties', () => {
  it('replaces one property and leaves the other lines as they were', () => {
    const raw = '---\ntitle:   kept   as is\nstatus: Todo # a comment\ntags: [a, b]\n---\nBody\n';
    expect(setProperties(raw, { status: 'Done' })).toBe(
      '---\ntitle:   kept   as is\nstatus: Done\ntags: [a, b]\n---\nBody\n',
    );
  });

  it('replaces a list written over several lines, and writes lists the way Obsidian does', () => {
    const raw = '---\ntags:\n  - a\n  - b\nstatus: Todo\n---\nBody';
    expect(setProperties(raw, { tags: ['c'] })).toBe('---\ntags:\n  - c\nstatus: Todo\n---\nBody');
  });

  it('adds a missing property at the end of the frontmatter', () => {
    expect(setProperties('---\nstatus: Todo\n---\nBody', { priority: 'high' })).toBe(
      '---\nstatus: Todo\npriority: high\n---\nBody',
    );
  });

  it('starts a frontmatter when the note has none', () => {
    expect(setProperties('Body', { status: 'Todo' })).toBe('---\nstatus: Todo\n---\nBody');
    expect(setProperties('', { status: 'Todo' })).toBe('---\nstatus: Todo\n---\n');
  });

  it('removes a property set to null', () => {
    expect(setProperties('---\nstatus: Todo\nowner:\n  - me\n---\nBody', { owner: null })).toBe(
      '---\nstatus: Todo\n---\nBody',
    );
  });

  it('quotes a text YAML would read as something else', () => {
    const raw = setProperties('---\n---\n', {
      parent: '[[Ship v1]]',
      note: 'a: b',
      size: '3',
      flag: 'true',
      empty: '',
      date: '2026-12-24',
      plain: 'Ship it',
    });
    expect(raw).toBe(
      '---\nparent: "[[Ship v1]]"\nnote: "a: b"\nsize: "3"\nflag: "true"\nempty: ""\ndate: 2026-12-24\nplain: Ship it\n---\n',
    );
    expect(readProperties(raw)).toMatchObject({
      parent: '[[Ship v1]]',
      note: 'a: b',
      size: '3',
      flag: 'true',
      date: '2026-12-24',
      plain: 'Ship it',
    });
  });

  it('quotes times, binary numbers and control characters, which YAML would read otherwise or refuse', () => {
    const values = { start: '10:30', code: '0b101', met: '2026-12-12 10:00:00', bell: 'ring\u0007', del: 'x\u007f' };
    expect(readProperties(setProperties('---\n---\n', values))).toEqual(values);
  });

  it('writes numbers and checkboxes as such', () => {
    expect(setProperties('---\n---\n', { size: 3, done: false })).toBe('---\nsize: 3\ndone: false\n---\n');
  });

  it("keeps the note's Windows line breaks", () => {
    expect(setProperties('---\r\nstatus: Todo\r\n---\r\nBody', { status: 'Done', size: 1 })).toBe(
      '---\r\nstatus: Done\r\nsize: 1\r\n---\r\nBody',
    );
  });

  it('keeps each line its own line break when the note mixes them', () => {
    expect(setProperties('---\nstatus: Todo\npriority: high\n---\nBody\r\nx', { status: 'Done' })).toBe(
      '---\nstatus: Done\npriority: high\n---\nBody\r\nx',
    );
    expect(setProperties('---\r\nstatus: Todo\npriority: high\r\n---\r\nBody', { status: 'Done' })).toBe(
      '---\r\nstatus: Done\npriority: high\r\n---\r\nBody',
    );
  });

  it('recognises delimiters followed by spaces, and keeps them', () => {
    expect(setProperties('--- \nstatus: Todo\n---  \nBody', { status: 'Done' })).toBe(
      '--- \nstatus: Done\n---  \nBody',
    );
  });

  it('keeps a closing line with no line break after it', () => {
    expect(setProperties('---\nstatus: Todo\n---', { status: 'Done' })).toBe('---\nstatus: Done\n---');
  });

  it('replaces a whole value, blank lines and comments inside it included', () => {
    const block = '---\ndescription: |\n  First.\n\n  Second.\nstatus: Todo\n---\nBody';
    expect(setProperties(block, { description: 'New' })).toBe('---\ndescription: New\nstatus: Todo\n---\nBody');
    expect(readProperties(setProperties(block, { description: null }))).toEqual({ status: 'Todo' });
    const list = '---\ntags:\n  - a\n\n  # - b\n  - c\n# a comment of its own\n\nstatus: Todo\n---\n';
    expect(setProperties(list, { tags: ['x'] })).toBe(
      '---\ntags:\n  - x\n# a comment of its own\n\nstatus: Todo\n---\n',
    );
  });

  it('finds a property whose name is quoted', () => {
    expect(setProperties('---\n"status": Todo\n\'size\': 2\n---\n', { status: 'Done', size: 3 })).toBe(
      '---\nstatus: Done\nsize: 3\n---\n',
    );
  });

  it('does not take a property for another one its name starts with', () => {
    expect(setProperties('---\nstatus_note: x\nstatus: Todo\n---\n', { status: 'Done' })).toBe(
      '---\nstatus_note: x\nstatus: Done\n---\n',
    );
  });

  it('changes nothing when there is nothing to change', () => {
    expect(setProperties('Body', {})).toBe('Body');
    expect(setProperties('Body', { owner: null })).toBe('Body');
    expect(setProperties('---\nstatus: Todo\n---\nBody', { owner: null })).toBe('---\nstatus: Todo\n---\nBody');
  });
});

describe('appendListItem', () => {
  it('adds an item after the last one, leaving the others as written', () => {
    const raw =
      '---\nhistory:\n    - {when: 2026-12-01, what: Found}\n    - 2026-12-02 Applied\nstatus: Applied\n---\n';
    expect(appendListItem(raw, 'history', '2026-12-12 Interview')).toBe(
      '---\nhistory:\n    - {when: 2026-12-01, what: Found}\n    - 2026-12-02 Applied\n    - 2026-12-12 Interview\nstatus: Applied\n---\n',
    );
  });

  it('starts the list when the note has none, and turns a single value into a list', () => {
    expect(appendListItem('---\nstatus: Todo\n---\n', 'history', '2026-12-12 Todo')).toBe(
      '---\nstatus: Todo\nhistory:\n  - 2026-12-12 Todo\n---\n',
    );
    expect(appendListItem('---\nhistory: 2026-12-01 Found\n---\n', 'history', '2026-12-12 Applied')).toBe(
      '---\nhistory:\n  - 2026-12-01 Found\n  - 2026-12-12 Applied\n---\n',
    );
    expect(appendListItem('---\nhistory: [a, b]\n---\n', 'history', 'c')).toBe(
      '---\nhistory:\n  - a\n  - b\n  - c\n---\n',
    );
  });
});

describe('updateTask', () => {
  let vault: string;
  const today = new Date(2026, 11, 12, 10);
  const file = () => join(vault, 'Projects', 'Site', 'Plan.md');
  const read = () => readFileSync(file(), 'utf8');
  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), 'kasten-task-'));
    mkdirSync(join(vault, 'Projects', 'Site'), { recursive: true });
    writeFileSync(file(), '---\nstatus: To do\npriority: low\n---\nBody');
  });

  it('sets properties when they still hold the values the user saw', async () => {
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { priority: 'high' },
      expect: { priority: 'low' },
      at: today,
    });
    expect(read()).toBe('---\nstatus: To do\npriority: high\n---\nBody');
  });

  it('dates a status change in the history, oldest first', async () => {
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { status: 'In progress' },
      expect: { status: 'To do' },
      at: today,
    });
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { status: 'Done' },
      expect: { status: 'In progress' },
      at: new Date(2026, 11, 14),
    });
    expect(readProperties(read())).toMatchObject({
      status: 'Done',
      history: ['2026-12-12 In progress', '2026-12-14 Done'],
    });
  });

  it("dates it in the vault's format, but keeps YYYY-MM-DD in a history that has it (ADR 0053)", async () => {
    const move = (from: string, to: string) =>
      updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
        set: { status: to },
        expect: { status: from },
        at: today,
        dateFormat: 'DD-MM-YYYY',
      });
    await move('To do', 'Done');
    expect(readProperties(read()).history).toEqual(['12-12-2026 Done']);
    writeFileSync(file(), '---\nstatus: To do\nhistory:\n  - 2026-12-01 To do\n---\nBody');
    await move('To do', 'Done');
    expect(readProperties(read()).history).toEqual(['2026-12-01 To do', '2026-12-12 Done']);
  });

  it('does not date a status set to the one it already has', async () => {
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { status: 'To do' },
      expect: { status: 'To do' },
      at: today,
    });
    expect(readProperties(read()).history).toBeUndefined();
  });

  it('does not date a status that only loses its stray spaces', async () => {
    writeFileSync(file(), '---\nstatus: "Done "\n---\nBody');
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { status: 'Done' },
      expect: { status: 'Done ' },
      at: today,
    });
    expect(read()).toBe('---\nstatus: Done\n---\nBody');
  });

  it('adds the new status to the history without rewriting the entries already there', async () => {
    writeFileSync(file(), '---\nstatus: To do\nhistory:\n  - {when: 2026-12-01, what: Found}\n---\nBody');
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { status: 'Done' },
      expect: { status: 'To do' },
      at: today,
    });
    expect(read()).toBe(
      '---\nstatus: Done\nhistory:\n  - {when: 2026-12-01, what: Found}\n  - 2026-12-12 Done\n---\nBody',
    );
  });

  it('refuses when a property changed since the user saw it, and gives the properties as they are now', async () => {
    writeFileSync(file(), '---\nstatus: Done\npriority: low\n---\nBody');
    const error = await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { status: 'In progress' },
      expect: { status: 'To do' },
      at: today,
    }).catch((failure) => failure);
    expect(error).toBeInstanceOf(PropertyConflictError);
    expect(error.current).toEqual({ status: 'Done', priority: 'low' });
    expect(read()).toBe('---\nstatus: Done\npriority: low\n---\nBody');
  });

  it('treats a property expected empty as one the note does not have', async () => {
    await updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
      set: { owner: 'me' },
      expect: { owner: null },
      at: today,
    });
    expect(readProperties(read()).owner).toBe('me');
  });

  it('refuses to change a property without the value the user saw for it', async () => {
    await expect(
      updateTask(siteVault(vault), 'Projects/Site/Plan.md', { set: { status: 'Done' }, expect: {}, at: today }),
    ).rejects.toBeInstanceOf(UnexpectedChangeError);
    expect(read()).toBe('---\nstatus: To do\npriority: low\n---\nBody');
  });

  it('refuses a note whose frontmatter it cannot read, rather than rebuild its history from nothing', async () => {
    const unreadable = '---\nstatus: Applied\ntitle: Offer: frontend\nhistory:\n  - 2026-12-01 Found\n---\nBody';
    writeFileSync(file(), unreadable);
    await expect(
      updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
        set: { status: 'Interview' },
        expect: { status: null },
        at: today,
      }),
    ).rejects.toBeInstanceOf(UnreadablePropertiesError);
    expect(read()).toBe(unreadable);
  });

  it('refuses a note where a YAML alias holds itself, and leaves it as it was', async () => {
    const cyclic = '---\nstatus: To do\na: &a [*a]\n---\nBody';
    writeFileSync(file(), cyclic);
    await expect(
      updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
        set: { status: 'Done' },
        expect: { status: 'To do' },
        at: today,
      }),
    ).rejects.toBeInstanceOf(UnreadablePropertiesError);
    expect(read()).toBe(cyclic);
  });

  it('refuses a write that would change properties it was not asked to change', async () => {
    const aliased = '---\nbase: &b To do\nstatus: *b\n---\nBody';
    writeFileSync(file(), aliased);
    await expect(
      updateTask(siteVault(vault), 'Projects/Site/Plan.md', {
        set: { base: 'Other' },
        expect: { base: 'To do' },
        at: today,
      }),
    ).rejects.toBeInstanceOf(PropertyWriteError);
    expect(read()).toBe(aliased);
  });

  it('says when the task is gone', async () => {
    await expect(
      updateTask(siteVault(vault), 'Projects/Site/Gone.md', {
        set: { status: 'Done' },
        expect: { status: 'To do' },
        at: today,
      }),
    ).rejects.toBeInstanceOf(NoteNotFoundError);
  });
});

describe('bodyOf and withBody', () => {
  it('reads the body after the frontmatter, the whole note when it has none', () => {
    expect(bodyOf('---\nstatus: Todo\n---\nBody\n')).toBe('Body\n');
    expect(bodyOf('---\r\nstatus: Todo\r\n---\r\n\r\nBody')).toBe('\r\nBody');
    expect(bodyOf('No frontmatter\n')).toBe('No frontmatter\n');
    expect(bodyOf('---\nstatus: Todo\n---')).toBe('');
  });

  it('replaces the body and keeps the frontmatter byte for byte', () => {
    expect(withBody('---\ntitle:   as is # comment\n---\nOld\n', 'New\n')).toBe(
      '---\ntitle:   as is # comment\n---\nNew\n',
    );
    expect(withBody('Old', 'New')).toBe('New');
  });

  it('breaks the closing line when it had no break and a body follows', () => {
    expect(withBody('---\nstatus: Todo\n---', 'Body')).toBe('---\nstatus: Todo\n---\nBody');
    expect(withBody('---\r\nstatus: Todo\r\n---', 'Body')).toBe('---\r\nstatus: Todo\r\n---\r\nBody');
    expect(withBody('---\nstatus: Todo\n---', '')).toBe('---\nstatus: Todo\n---');
  });
});

describe('updateTask with a body', () => {
  let vault: string;
  const today = new Date(2026, 11, 12, 10);
  const path = 'Projects/Site/Plan.md';
  const file = () => join(vault, 'Projects', 'Site', 'Plan.md');
  const read = () => readFileSync(file(), 'utf8');
  const from = (body: string, text: string) => bodyChange({ text, version: bodyVersion(body) }, bodyVersion);
  beforeEach(() => {
    vault = mkdtempSync(join(tmpdir(), 'kasten-task-body-'));
    mkdirSync(join(vault, 'Projects', 'Site'), { recursive: true });
    writeFileSync(file(), '---\nstatus: To do\npriority: low\n---\nBody\n');
  });

  it('saves the properties and the body in one write', async () => {
    await updateTask(siteVault(vault), path, {
      set: { status: 'Done' },
      expect: { status: 'To do' },
      body: from('Body\n', 'New body\n'),
      at: today,
    });
    expect(read()).toBe('---\nstatus: Done\npriority: low\nhistory:\n  - 2026-12-12 Done\n---\nNew body\n');
  });

  it('saves the body alone, the frontmatter left as it was', async () => {
    await updateTask(siteVault(vault), path, { set: {}, expect: {}, body: from('Body\n', 'Only this\n'), at: today });
    expect(read()).toBe('---\nstatus: To do\npriority: low\n---\nOnly this\n');
  });

  it('saves the body even when a property it does not change moved on disk meanwhile', async () => {
    writeFileSync(file(), '---\nstatus: Done\npriority: low\n---\nBody\n');
    await updateTask(siteVault(vault), path, { set: {}, expect: {}, body: from('Body\n', 'Mine\n'), at: today });
    expect(read()).toBe('---\nstatus: Done\npriority: low\n---\nMine\n');
  });

  it('refuses when the body changed since it was read, and gives the body as it is now', async () => {
    writeFileSync(file(), '---\nstatus: To do\npriority: low\n---\nTheirs\n');
    const error = await updateTask(siteVault(vault), path, {
      set: { priority: 'high' },
      expect: { priority: 'low' },
      body: from('Body\n', 'Mine\n'),
      at: today,
    }).catch((failure) => failure);
    expect(error).toBeInstanceOf(BodyConflictError);
    expect(error.current).toEqual({ body: 'Theirs\n', version: bodyVersion('Theirs\n') });
    expect(read()).toBe('---\nstatus: To do\npriority: low\n---\nTheirs\n');
  });

  it('refuses a body that would read as a frontmatter, in a note that has none', async () => {
    writeFileSync(file(), 'Plain\n');
    await expect(
      updateTask(siteVault(vault), path, {
        set: {},
        expect: {},
        body: from('Plain\n', '---\nstatus: x\n---\n'),
        at: today,
      }),
    ).rejects.toBeInstanceOf(BodyReadsAsPropertiesError);
    expect(read()).toBe('Plain\n');
  });

  it('gives a body to a note without a frontmatter whose properties change', async () => {
    writeFileSync(file(), 'Plain\n');
    await updateTask(siteVault(vault), path, {
      set: { owner: 'me' },
      expect: { owner: null },
      body: from('Plain\n', 'Edited\n'),
      at: today,
    });
    expect(read()).toBe('---\nowner: me\n---\nEdited\n');
  });
});
