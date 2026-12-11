import { describe, expect, it } from 'vitest';
import { availableModes } from './modes';

describe('availableModes', () => {
  it('always offers search, then each configured model', () => {
    expect(availableModes({ defaultMode: 'search', local: null, claude: null })).toEqual(['search']);
    expect(availableModes({ defaultMode: 'claude', local: { url: 'http://127.0.0.1:1/v1', model: '' }, claude: { model: 'sonnet', command: 'claude' } })).toEqual([
      'search',
      'local',
      'claude',
    ]);
  });
});
