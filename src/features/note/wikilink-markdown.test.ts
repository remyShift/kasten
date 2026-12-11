import { describe, expect, it } from 'vitest';
import { wikilinksToMarkdown } from './wikilink-markdown';

const notes: Record<string, string> = { cqrs: 'Knowledge/CQRS.md', repository: 'Knowledge/Repository.md' };
const files: Record<string, string> = { 'diagram.png': 'Images/diagram.png' };
const resolvers = {
  resolveNote: (target: string) => notes[target.toLowerCase()] ?? null,
  resolveAttachment: (target: string) => files[target.toLowerCase()] ?? null,
};
const convert = (md: string) => wikilinksToMarkdown(md, resolvers);

describe('wikilinksToMarkdown', () => {
  it('turns a resolved link into a link to the note page', () => {
    expect(convert('See [[CQRS]].')).toBe('See [CQRS](</notes/Knowledge/CQRS>).');
  });

  it('uses the alias as text, or the target with its heading', () => {
    expect(convert('[[CQRS|the pattern]] and [[Repository#Usage]]')).toBe(
      '[the pattern](</notes/Knowledge/CQRS>) and [Repository › Usage](</notes/Knowledge/Repository>)',
    );
  });

  it('marks unresolved links', () => {
    expect(convert('[[Ghost]]')).toBe('[Ghost](#missing)');
  });

  it('embeds images from the vault and links other embeds', () => {
    expect(convert('![[diagram.png]] ![[CQRS]] ![[gone.png]]')).toBe(
      '![diagram.png](</api/vault-file?path=Images%2Fdiagram.png>) [CQRS](</notes/Knowledge/CQRS>) [gone.png](#missing)',
    );
  });

  it('escapes brackets in link text', () => {
    expect(convert('[[CQRS|a [b c]]')).toBe('[a \\[b c](</notes/Knowledge/CQRS>)');
  });

  it('leaves code untouched', () => {
    const md = 'inline `[[CQRS]]` here\n```\n[[CQRS]]\n```\n[[CQRS]]';
    expect(convert(md)).toBe('inline `[[CQRS]]` here\n```\n[[CQRS]]\n```\n[CQRS](</notes/Knowledge/CQRS>)');
  });
});
