import { describe, expect, it } from 'vitest';
import { packagesReachedFrom } from '@/testing/imports';

const FILES_AND_PROGRAMS = /^(node:)?(fs|child_process)(\/| )/;

describe('what the Obsidian plugin reads the vault with', () => {
  it.each([
    'features/desk/desk-data.ts',
    'vault-index/day-counts.ts',
    'vault-index/frontmatter.ts',
    'vault-index/graph-builder.ts',
    'vault-index/graph-changes.ts',
  ])('is free of the file system and of other programs: %s (ADR 0039)', (entry) => {
    expect(packagesReachedFrom(entry).filter((name) => FILES_AND_PROGRAMS.test(name))).toEqual([]);
  });

  it('is told apart from what the site reads with, which has both', () => {
    const reached = packagesReachedFrom('vault-index/activity.ts');
    expect(reached).toContain('node:child_process (src/vault-index/activity.ts)');
    expect(reached).toContain('node:fs (src/vault-index/activity.ts)');
  });
});
