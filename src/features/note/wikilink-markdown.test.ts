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

  it('uses the alias as text, or the target with its heading, and keeps the heading as an anchor', () => {
    expect(convert('[[CQRS|the pattern]] and [[Repository#Usage notes]]')).toBe(
      '[the pattern](</notes/Knowledge/CQRS>) and [Repository › Usage notes](</notes/Knowledge/Repository#usage-notes>)',
    );
  });

  it('links a heading of the same note', () => {
    expect(convert('[[#Local heading]] and [[#Local heading|up]]')).toBe(
      '[Local heading](#local-heading) and [up](#local-heading)',
    );
  });

  it('ignores the size given to an embedded image', () => {
    expect(convert('![[diagram.png|300]] ![[diagram.png|300x200]]')).toBe(
      '![diagram.png](</api/vault-file?path=Images%2Fdiagram.png>) ![diagram.png](</api/vault-file?path=Images%2Fdiagram.png>)',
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

  it('only closes a code fence with the same marker, at least as long', () => {
    const md = '````\n```\n[[CQRS]]\n````\n~~~\n[[CQRS]]\n```\n[[CQRS]]\n~~~\n[[CQRS]]';
    expect(convert(md)).toBe(
      '````\n```\n[[CQRS]]\n````\n~~~\n[[CQRS]]\n```\n[[CQRS]]\n~~~\n[CQRS](</notes/Knowledge/CQRS>)',
    );
  });

  it('leaves code untouched', () => {
    const md = 'inline `[[CQRS]]` here\n```\n[[CQRS]]\n```\n[[CQRS]]';
    expect(convert(md)).toBe('inline `[[CQRS]]` here\n```\n[[CQRS]]\n```\n[CQRS](</notes/Knowledge/CQRS>)');
  });

  it('rewrites text inside lines, never a line break, so a checkbox keeps its line number (ADR 0024)', () => {
    const md =
      '- [ ] see [[CQRS|alias]] and ![[diagram.png]]\n```\n[[Ghost]]\n```\n\t- [x] [[Ghost#Head]]\r\n- [ ] `[[CQRS]]`\r[[#Top]]\n';
    expect(convert(md).match(/\r\n|\r|\n/g)).toEqual(md.match(/\r\n|\r|\n/g));
  });
});
