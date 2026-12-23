import { describe, expect, it } from 'vitest';
import { buildContext } from './context';
import { noSemanticSearch } from './semantic-search';

describe('buildContext', () => {
  it('reads a note whose frontmatter is not valid YAML, without its frontmatter', async () => {
    const context = await buildContext('offer', {
      read: async () => '---\ntitle: Offer: frontend\n---\nApply before Friday.',
      semantic: noSemanticSearch,
      fullText: () => ['Jobs/Offer.md'],
    });
    expect(context.notes).toEqual([{ path: 'Jobs/Offer.md', title: 'Offer', excerpt: 'Apply before Friday.' }]);
  });
});
