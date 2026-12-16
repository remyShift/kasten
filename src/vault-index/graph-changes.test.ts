import { describe, expect, it } from 'vitest';
import { drawersFor, type DrawerInput } from './drawers';
import { buildGraph, type SourceFile } from './graph-builder';
import { applyNoteChanges, type NoteChange } from './graph-changes';
import { backlinks, outgoing, searchText } from './graph-queries';
import { applyGraphSchema, replaceGraph } from './graph-store';
import { openDatabase, selectAll, type Database } from './sqlite';

type DrawerSetting = DrawerInput[] | 'auto';

const note = (relativePath: string, raw = '', mtimeMs = 1): SourceFile => ({
  relativePath,
  raw,
  mtimeMs,
  birthtimeMs: 1,
});
const written = (relativePath: string, raw = '', mtimeMs = 2): NoteChange => ({
  kind: 'written',
  file: note(relativePath, raw, mtimeMs),
});
const renamed = (from: string, to: string): NoteChange => ({ kind: 'renamed', from, to });
const deleted = (path: string): NoteChange => ({ kind: 'deleted', path });

const relativePaths = (files: SourceFile[]) => files.map((file) => file.relativePath);

function rebuilt(files: SourceFile[], setting: DrawerSetting = 'auto'): Database {
  const db = openDatabase(':memory:');
  applyGraphSchema(db);
  replaceGraph(db, buildGraph(files, drawersFor(setting, relativePaths(files))));
  return db;
}

/** The vault's files after a change, as the next scan would list them. */
function filesAfter(files: SourceFile[], change: NoteChange): SourceFile[] {
  if (change.kind === 'deleted') return files.filter((file) => file.relativePath !== change.path);
  if (change.kind === 'renamed') {
    return files.map((file) => (file.relativePath === change.from ? { ...file, relativePath: change.to } : file));
  }
  const isKnown = files.some((file) => file.relativePath === change.file.relativePath);
  if (!isKnown) return [...files, change.file];
  return files.map((file) => (file.relativePath === change.file.relativePath ? change.file : file));
}

const SEARCHED_WORDS = ['alpha', 'beta', 'cafe', 'note', 'index'];

/** Everything a reader can get out of the index, search scores included. Row ids may differ, row order may not. */
function contentOf(db: Database) {
  // Fails when the full-text index no longer matches the text it was built from.
  db.exec("INSERT INTO notes_fts (notes_fts) VALUES ('integrity-check')");
  const search = db.prepare(
    'SELECT path, bm25(notes_fts, 0.0, 10.0, 1.0) AS score FROM notes_fts WHERE notes_fts MATCH ? ORDER BY score',
  );
  return {
    notes: selectAll(db.prepare('SELECT * FROM notes ORDER BY rowid')),
    texts: selectAll(db.prepare('SELECT path, title, body FROM notes_fts ORDER BY rowid')),
    links: linksIn(db),
    searches: SEARCHED_WORDS.map((word) => selectAll(search, word)),
  };
}

const linksIn = (db: Database) => selectAll(db.prepare('SELECT * FROM links ORDER BY src, rowid'));

const pathsOf = (notes: { path: string }[]) => notes.map(({ path }) => path);

describe('a note written', () => {
  it('for the first time revives the links that were waiting for it', () => {
    const db = rebuilt([note('A.md', 'See [[B]].')]);
    applyNoteChanges(db, [written('Deep/B.md', 'Here now.')], 'auto');
    expect(pathsOf(outgoing(db, 'A.md'))).toEqual(['Deep/B.md']);
    expect(pathsOf(searchText(db, 'here', 5))).toEqual(['Deep/B.md']);
  });

  it('takes over a link when its path is shorter than that of its namesake', () => {
    const db = rebuilt([note('A.md', '[[B]]'), note('Deep/B.md')]);
    applyNoteChanges(db, [written('B.md')], 'auto');
    expect(pathsOf(outgoing(db, 'A.md'))).toEqual(['B.md']);
    expect(backlinks(db, 'Deep/B.md')).toEqual([]);
  });

  it('again is found by its new text and links, no longer by the old ones', () => {
    const db = rebuilt([note('A.md', 'Old words. [[B]]'), note('B.md'), note('C.md')]);
    applyNoteChanges(db, [written('A.md', 'New text. [[C]] [[Nowhere]]')], 'auto');
    expect(searchText(db, 'old', 5)).toEqual([]);
    expect(pathsOf(searchText(db, 'new', 5))).toEqual(['A.md']);
    expect(pathsOf(outgoing(db, 'A.md'))).toEqual(['C.md']);
  });
});

describe('a note renamed', () => {
  it('keeps its text and its own links, and takes the links that name it', () => {
    const db = rebuilt([
      note('Old.md', 'Some text. [[C]]'),
      note('A.md', '[[Old]]'),
      note('B.md', '[[New]]'),
      note('C.md'),
    ]);
    applyNoteChanges(db, [renamed('Old.md', 'New.md')], 'auto');
    expect(pathsOf(backlinks(db, 'New.md'))).toEqual(['B.md']);
    expect(pathsOf(outgoing(db, 'New.md'))).toEqual(['C.md']);
    expect(outgoing(db, 'A.md')).toEqual([]);
    expect(searchText(db, 'some', 5)).toMatchObject([{ path: 'New.md', title: 'New' }]);
  });

  it('to another folder changes drawer, and what its relative links reach', () => {
    const db = rebuilt([note('A/Note.md', '[[./Other]]'), note('A/Other.md'), note('B/Other.md')]);
    applyNoteChanges(db, [renamed('A/Note.md', 'B/Note.md')], 'auto');
    expect(outgoing(db, 'B/Note.md')).toMatchObject([{ path: 'B/Other.md', drawer: 'B' }]);
    expect(searchText(db, 'note', 5)).toMatchObject([{ path: 'B/Note.md', drawer: 'B' }]);
  });
});

describe('several changes sent together', () => {
  it('that end on the same paths still resolve the relative links of the note that moved', () => {
    const db = rebuilt([note('A/Note.md'), note('A/Other.md'), note('B/Other.md'), note('B/Note.md', '[[./Other]]')]);
    const swap = [
      deleted('A/Note.md'),
      deleted('A/Other.md'),
      deleted('B/Other.md'),
      renamed('B/Note.md', 'A/Note.md'),
    ];
    applyNoteChanges(db, [...swap, written('A/Other.md'), written('B/Other.md'), written('B/Note.md')], 'auto');
    expect(pathsOf(outgoing(db, 'A/Note.md'))).toEqual(['A/Other.md']);
  });
});

describe('a note deleted', () => {
  it('leaves its namesake the links it held, and the others dead', () => {
    const db = rebuilt([note('A.md', '[[B]] [[C]]'), note('B.md'), note('Deep/B.md'), note('C.md', 'Gone soon.')]);
    applyNoteChanges(db, [deleted('B.md'), deleted('C.md')], 'auto');
    expect(pathsOf(outgoing(db, 'A.md'))).toEqual(['Deep/B.md']);
    expect(searchText(db, 'gone', 5)).toEqual([]);
  });

  it('that the index never held, such as an excluded note, changes nothing', () => {
    const db = rebuilt([note('A.md', 'alpha')]);
    const before = contentOf(db);
    applyNoteChanges(db, [deleted('Templates/Daily.md')], 'auto');
    expect(contentOf(db)).toEqual(before);
  });
});

describe('the drawers given back', () => {
  it('follow the number of notes per folder, since their order gives their colour', () => {
    const db = rebuilt([note('A/1.md'), note('A/2.md'), note('B/1.md')]);
    const ids = (changes: NoteChange[]) => applyNoteChanges(db, changes, 'auto').map((drawer) => drawer.id);
    expect(ids([])).toEqual(['A', 'B']);
    expect(ids([written('B/2.md'), written('B/3.md')])).toEqual(['B', 'A']);
    expect(ids([written('C/1.md')])).toEqual(['B', 'A', 'C']);
    expect(ids([deleted('A/1.md'), renamed('A/2.md', 'C/2.md')])).toEqual(['B', 'C']);
  });

  it('stay those of the settings when the user configured them', () => {
    const drawers = [{ label: 'Code', folder: 'Notes/Code', key: 'X' }];
    const db = rebuilt([note('Notes/a.md')], drawers);
    expect(applyNoteChanges(db, [renamed('Notes/a.md', 'Notes/Code/a.md')], drawers)).toEqual([
      { id: 'Notes/Code', label: 'Code', key: 'X', folder: 'Notes/Code' },
    ]);
    expect(searchText(db, 'a', 5)).toMatchObject([{ drawer: 'Notes/Code' }]);
  });
});

describe('a change that cannot be applied', () => {
  const files = [note('A.md', 'alpha [[B]]'), note('B.md', 'beta')];
  const valid = [written('A.md', 'gamma'), written('C.md', '[[A]]'), deleted('B.md')];

  it.each([
    ['renames a note the index does not hold', renamed('Missing.md', 'D.md')],
    ['renames a note onto another one', renamed('C.md', 'A.md')],
  ])('%s: it throws, and the changes sent with it are undone', (_, impossible) => {
    const db = rebuilt(files);
    const before = contentOf(db);
    expect(() => applyNoteChanges(db, [...valid, impossible], 'auto')).toThrow();
    expect(contentOf(db)).toEqual(before);
  });
});

/** Deterministic, so a failing run can be replayed from its seed (mulberry32). */
function randomFrom(seed: number): (below: number) => number {
  let state = seed;
  return (below) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % below;
  };
}

const NFD_CAFE = 'Café'.normalize('NFD');
const NFC_CAFE = 'Café'.normalize('NFC');
const FOLDERS = ['', 'A/', 'A/B/', 'B/', `${NFD_CAFE}/`, `${NFC_CAFE}/`, 'A.B/'];
// `note` beside `Note`: two notes on a case-sensitive file system.
const NAMES = ['Note', 'note', 'Index', 'A', 'B', NFD_CAFE, NFC_CAFE];
const LINK_PREFIXES = ['', '', 'A/', 'B/', './', '../', '/', './A/../', `${NFD_CAFE}/`];
const WORDS = ['alpha', 'beta', NFD_CAFE, NFC_CAFE, 'note', '---', '```\n[[A]]\n```'];
const FRONTMATTERS = ['', '---\nstatus: Todo\ntags: [x, y]\n---\n', '---\ntitle: not: yaml\n---\n'];

function randomVault(seed: number) {
  const below = randomFrom(seed);
  const pick = <Item>(items: Item[]): Item => items[below(items.length)] as Item;
  const path = () => `${pick(FOLDERS)}${pick(NAMES)}.md`;
  const link = () =>
    `${pick(['', '', '!'])}[[${pick(LINK_PREFIXES)}${pick(NAMES)}${pick(['', '.md', '#Part|alias'])}]]`;
  const raw = () =>
    pick(FRONTMATTERS) + Array.from({ length: below(6) }, () => (below(2) ? link() : pick(WORDS))).join(' ');
  const file = (relativePath = path()) => note(relativePath, raw(), below(1000) + 0.5);

  function change(files: SourceFile[]): NoteChange {
    const known = files.length > 0 ? pick(files).relativePath : path();
    const kind = below(10);
    if (kind < 4) return { kind: 'written', file: file() };
    if (kind < 6) return { kind: 'written', file: file(known) };
    const target = path();
    const isFree = files.length > 0 && files.every(({ relativePath }) => relativePath !== target);
    return kind < 8 && isFree ? renamed(known, target) : deleted(known);
  }

  return { below, change };
}

describe('after any series of changes, the index is the one a full rebuild gives', () => {
  const settings: [string, DrawerSetting][] = [
    ['automatic drawers', 'auto'],
    [
      'configured drawers',
      [
        { label: 'A', folder: 'A' },
        { label: 'Nested', folder: 'A/B' },
        { label: 'Coffee', folder: NFC_CAFE },
      ],
    ],
  ];
  const seeds = Array.from({ length: 20 }, (_, seed) => seed);

  it.each(settings.flatMap(([name, setting]) => seeds.map((seed) => ({ name, setting, seed }))))(
    'with $name, seed $seed',
    ({ setting, seed }) => {
      const vault = randomVault(seed);
      let files: SourceFile[] = [];
      const db = rebuilt(files, setting);
      for (let round = 0; round < 40; round += 1) {
        const changes = Array.from({ length: 1 + vault.below(3) }, () => {
          const change = vault.change(files);
          files = filesAfter(files, change);
          return change;
        });
        const drawers = applyNoteChanges(db, changes, setting);
        const step = `round ${round}: ${JSON.stringify(changes)}`;
        expect(contentOf(db), step).toEqual(contentOf(rebuilt(files, setting)));
        // A scan may list the files in another order, which must not change what a link reaches.
        expect(linksIn(db), step).toEqual(linksIn(rebuilt(files.toReversed(), setting)));
        expect(drawers, step).toEqual(drawersFor(setting, relativePaths(files)));
      }
    },
  );
});
