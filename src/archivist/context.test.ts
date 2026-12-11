import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildContext, MAX_CHARS_PER_NOTE, MAX_TOTAL_CHARS, promptFor, SYSTEM_PROMPT } from './context';
import type { SemanticSearch } from './semantic-search';

const vault = mkdtempSync(join(tmpdir(), 'tiroir-context-'));
mkdirSync(join(vault, 'Knowledge'));
writeFileSync(join(vault, 'Knowledge', 'CQRS.md'), '---\ntags: [ddd]\n---\nSplit reads from writes.');
writeFileSync(join(vault, 'Knowledge', 'Repository.md'), 'Access to aggregates.');
writeFileSync(join(vault, 'Long.md'), 'a'.repeat(MAX_CHARS_PER_NOTE * 2));

const semantic = (paths: string[]): SemanticSearch => ({ search: async () => paths });
const noFullText = () => [];

describe('buildContext', () => {
  it('keeps the order of the semantic search, with titles, paths and bodies read from disk', async () => {
    const context = await buildContext('reads and writes', { vaultDir: vault, semantic: semantic(['Knowledge/Repository.md', 'Knowledge/CQRS.md']), fullText: noFullText });
    expect(context.notes.map((n) => [n.path, n.title])).toEqual([
      ['Knowledge/Repository.md', 'Repository'],
      ['Knowledge/CQRS.md', 'CQRS'],
    ]);
    expect(context.notes[1].excerpt).toBe('Split reads from writes.');
  });

  it('truncates each note and the whole context', async () => {
    const one = await buildContext('q', { vaultDir: vault, semantic: semantic(['Long.md']), fullText: noFullText });
    expect(one.notes[0].excerpt.length).toBeLessThanOrEqual(MAX_CHARS_PER_NOTE + 1);
    expect(one.notes[0].excerpt.endsWith('…')).toBe(true);

    const many = Array.from({ length: 20 }, (_, i) => `Long${i}.md`);
    for (const p of many) writeFileSync(join(vault, p), 'b'.repeat(MAX_CHARS_PER_NOTE));
    const all = await buildContext('q', { vaultDir: vault, semantic: semantic(many), fullText: noFullText });
    const total = all.notes.reduce((sum, n) => sum + n.excerpt.length, 0);
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_CHARS + all.notes.length);
    expect(all.notes.length).toBeLessThan(many.length);
  });

  it('never cuts a character in half', async () => {
    writeFileSync(join(vault, 'Emoji.md'), `a${'😀'.repeat(MAX_CHARS_PER_NOTE)}`);
    const [note] = (await buildContext('q', { vaultDir: vault, semantic: semantic(['Emoji.md']), fullText: noFullText })).notes;
    expect(note.excerpt).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
    expect(note.excerpt.endsWith('😀…')).toBe(true);
  });

  it('skips paths that are missing or unsafe', async () => {
    const context = await buildContext('q', { vaultDir: vault, semantic: semantic(['../etc/passwd', 'Missing.md', 'Knowledge/CQRS.md']), fullText: noFullText });
    expect(context.notes.map((n) => n.path)).toEqual(['Knowledge/CQRS.md']);
  });

  it('is empty when nothing is found', async () => {
    const context = await buildContext('q', { vaultDir: vault, semantic: semantic([]), fullText: noFullText });
    expect(context.notes).toEqual([]);
  });

  it('falls back to full-text search when semantic search finds nothing or fails', async () => {
    const fullText = (query: string) => (query === 'aggregates' ? ['Knowledge/Repository.md'] : []);
    expect((await buildContext('aggregates', { vaultDir: vault, semantic: semantic([]), fullText })).notes.map((n) => n.path)).toEqual(['Knowledge/Repository.md']);
    const failing: SemanticSearch = { search: async () => Promise.reject(new Error('timeout')) };
    expect((await buildContext('aggregates', { vaultDir: vault, semantic: failing, fullText })).notes.map((n) => n.path)).toEqual(['Knowledge/Repository.md']);
  });
});

describe('promptFor', () => {
  it('gives each excerpt with its title and path, then the question', async () => {
    const context = await buildContext('What is CQRS?', { vaultDir: vault, semantic: semantic(['Knowledge/CQRS.md']), fullText: noFullText });
    const prompt = promptFor(context);
    expect(prompt).toContain('[[CQRS]] (Knowledge/CQRS.md)');
    expect(prompt).toContain('Split reads from writes.');
    expect(prompt).toContain('Question: What is CQRS?\n');
  });

  it('labels each excerpt with the note file name and path, never with what the search server called it', async () => {
    const labelled: SemanticSearch = { search: async () => ['Knowledge/CQRS.md'] };
    const prompt = promptFor(await buildContext('q', { vaultDir: vault, semantic: labelled, fullText: noFullText }));
    expect(prompt.match(/^### .*$/gm)).toEqual(['### [[CQRS]] (Knowledge/CQRS.md)']);
  });

  it('repeats the language instruction right after the question', async () => {
    const prompt = promptFor(await buildContext("Qu'est-ce que CQRS ?", { vaultDir: vault, semantic: semantic([]), fullText: noFullText }));
    const afterQuestion = prompt.slice(prompt.indexOf("Question: Qu'est-ce que CQRS ?"));
    expect(afterQuestion).toMatch(/\n.*same language as the question/);
  });

  it('asks to cite notes as wikilinks, in the language of the question, from the excerpts only', () => {
    expect(SYSTEM_PROMPT).toMatch(/\[\[Title\]\]/);
    expect(SYSTEM_PROMPT).toMatch(/language of the question/);
    expect(SYSTEM_PROMPT).toMatch(/only the excerpts/);
    expect(SYSTEM_PROMPT).toMatch(/one sentence/);
  });
});
