import { describe, expect, it } from 'vitest';
import { packagesReachedFrom } from '@/testing/imports';

const FILES_AND_PROGRAMS = /^(node:)?(fs|child_process)(\/| )/;
/** The modules the plugin changes a vault with, through the access it gives them (ADR 0040). */
const AUTHORING = ['authoring/projects.ts', 'authoring/properties.ts'];
/** What the plugin's bundle may hold or ask Node for. */
const BUNDLED = /^(dayjs(\/\S+)?|js-yaml|node:path|node:sqlite) /;

describe('what the Obsidian plugin reads and changes the vault with', () => {
  it.each([
    'features/desk/desk-data.ts',
    'vault-index/day-counts.ts',
    'vault-index/frontmatter.ts',
    'vault-index/graph-builder.ts',
    'vault-index/graph-changes.ts',
  ])('is free of the file system and of other programs: %s (ADR 0039)', (entry) => {
    expect(packagesReachedFrom(entry).filter((name) => FILES_AND_PROGRAMS.test(name))).toEqual([]);
  });

  it.each(AUTHORING)('reaches only packages the plugin may bundle: %s (ADR 0040)', (entry) => {
    expect(packagesReachedFrom(entry).filter((name) => !BUNDLED.test(name))).toEqual([]);
  });

  it('is told apart from what the site reads with, which has both', () => {
    const reached = packagesReachedFrom('vault-index/activity.ts');
    expect(reached).toContain('node:child_process (src/vault-index/activity.ts)');
    expect(reached).toContain('node:fs (src/vault-index/activity.ts)');
  });
});
