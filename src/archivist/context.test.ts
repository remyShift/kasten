import { describe, expect, it } from 'vitest';
import { tempVault } from '@/testing/temp-vault';
import { buildContext } from './context';
import { noSemanticSearch } from './semantic-search';

describe('buildContext', () => {
  it('reads a note whose frontmatter is not valid YAML, without its frontmatter', async () => {
    const vaultDir = tempVault({ 'Jobs/Offer.md': '---\ntitle: Offer: frontend\n---\nApply before Friday.' });
    const context = await buildContext('offer', {
      vaultDir,
      semantic: noSemanticSearch,
      fullText: () => ['Jobs/Offer.md'],
    });
    expect(context.notes).toEqual([{ path: 'Jobs/Offer.md', title: 'Offer', excerpt: 'Apply before Friday.' }]);
  });
});
