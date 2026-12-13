import { describe, expect, it } from 'vitest';
import { draftFrom } from './draft';

const source = (path: string, cited: boolean) => ({
  path,
  title: path.split('/').pop()!.replace(/\.md$/, ''),
  cited,
  snippet: '',
});

describe('draftFrom', () => {
  it('is the answer itself, titled by the question, with its cited sources as wikilinks', () => {
    expect(
      draftFrom('What is CQRS?', 'It splits reads ([[CQRS]]).', [
        source('K/CQRS.md', true),
        source('K/Repository.md', false),
      ]),
    ).toEqual({
      title: 'What is CQRS',
      body: 'It splits reads ([[CQRS]]).\n\n## Sources\n\n- [[CQRS]]\n',
    });
  });

  it('lists every note consulted when none is cited, and disambiguates notes sharing a title', () => {
    const { body } = draftFrom('q', '', [source('A/Repository.md', false), source('B/Repository.md', false)]);
    expect(body).toBe('## Sources\n\n- [[A/Repository|Repository]]\n- [[B/Repository|Repository]]\n');
  });

  it('cuts a long question to the length a draft title takes', () => {
    expect(draftFrom('x'.repeat(600), 'Answer.', []).title).toHaveLength(500);
  });

  it('has no sources section without sources', () => {
    expect(draftFrom('q', 'Nothing found.', []).body).toBe('Nothing found.\n');
  });
});
