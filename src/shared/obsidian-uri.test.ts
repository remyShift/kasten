import { describe, expect, it } from 'vitest';
import { obsidianOpenUri } from './obsidian-uri';

describe('obsidianOpenUri', () => {
  it('opens a note of the vault named after its folder, without the .md extension', () => {
    expect(obsidianOpenUri('/Users/me/Notes Vault', 'Knowledge/Blind spots.md')).toBe(
      'obsidian://open?vault=Notes%20Vault&file=Knowledge%2FBlind%20spots',
    );
  });

  it('encodes characters that would break the query string', () => {
    expect(obsidianOpenUri('/v/My & Vault', 'A&B #1.md')).toBe(
      'obsidian://open?vault=My%20%26%20Vault&file=A%26B%20%231',
    );
  });
});
