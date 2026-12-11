import { describe, expect, it } from 'vitest';
import { answerSources, SNIPPET_LENGTH } from './sources';

const notes = [
  { path: 'Knowledge/Architecture/CQRS.md', title: 'CQRS', excerpt: '' },
  { path: 'Knowledge/Architecture/Repository.md', title: 'Repository', excerpt: '' },
  { path: 'Logs/Repository.md', title: 'Repository', excerpt: '' },
  { path: 'Knowledge/Blind spots.md', title: 'Blind spots', excerpt: '' },
];

describe('answerSources', () => {
  it('lists the cited notes in order of citation, then the other notes consulted', () => {
    expect(answerSources('See [[Blind spots]], then [[cqrs]] and [[Blind spots]] again.', notes).map(({ path, title, cited }) => ({ path, title, cited }))).toEqual([
      { path: 'Knowledge/Blind spots.md', title: 'Blind spots', cited: true },
      { path: 'Knowledge/Architecture/CQRS.md', title: 'CQRS', cited: true },
      { path: 'Knowledge/Architecture/Repository.md', title: 'Repository', cited: false },
      { path: 'Logs/Repository.md', title: 'Repository', cited: false },
    ]);
  });

  it('resolves aliases, headings and partial paths like Obsidian', () => {
    const cited = answerSources('[[CQRS#Reads|reads]] and [[Architecture/Repository|the pattern]]', notes).filter((s) => s.cited);
    expect(cited.map((s) => s.path)).toEqual(['Knowledge/Architecture/CQRS.md', 'Knowledge/Architecture/Repository.md']);
  });

  it('ignores citations of notes the archivist was not given', () => {
    expect(answerSources('[[Elsewhere]]', notes).every((s) => !s.cited)).toBe(true);
  });

  it('gives each source a short snippet of its excerpt on one line', () => {
    const [source] = answerSources('', [{ path: 'A.md', title: 'A', excerpt: `# A\n\nfirst line\n${'word '.repeat(200)}` }]);
    expect(source.snippet.startsWith('# A first line word')).toBe(true);
    expect(source.snippet.length).toBeLessThanOrEqual(SNIPPET_LENGTH + 1);
    expect(source.snippet.endsWith('…')).toBe(true);
  });

  it('has no sources without context', () => {
    expect(answerSources('[[CQRS]]', [])).toEqual([]);
  });
});
