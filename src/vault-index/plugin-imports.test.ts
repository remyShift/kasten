import { describe, expect, it } from 'vitest';
import { packagesReachedFrom } from '@/testing/imports';

const FILES_AND_PROGRAMS = /^(node:)?(fs|child_process)(\/| )/;
/** What draws the header and the projects for a host that is not the site (ADR 0041); the desk has `desk-imports.test.ts`. */
const DRAWN = [
  'features/shell/NamePlate.tsx',
  'features/shell/TabStrip.tsx',
  'features/projects/ProjectsView.tsx',
  'features/projects/ProjectBoard.tsx',
  'features/projects/ProjectTimeline.tsx',
  'features/projects/projects-host.tsx',
];
const DRAWS_ANYWHERE = /^(react|dayjs)(\/| )/;
/** What the project pages are worked out from. */
const PROJECTS_DATA = ['features/projects/projects-data.ts', 'features/projects/opened-note.ts'];
/** The modules the plugin changes a vault with, through the access it gives them (ADR 0040). */
const AUTHORING = ['authoring/projects.ts', 'authoring/properties.ts', 'authoring/find-project.ts'];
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

  it.each([...AUTHORING, ...PROJECTS_DATA])(
    'reaches only packages the plugin may bundle: %s (ADR 0040, 0041)',
    (entry) => {
      expect(packagesReachedFrom(entry).filter((name) => !BUNDLED.test(name))).toEqual([]);
    },
  );

  it('is told apart from what the site reads with, which has both', () => {
    const reached = packagesReachedFrom('vault-index/activity.ts');
    expect(reached).toContain('node:child_process (src/vault-index/activity.ts)');
    expect(reached).toContain('node:fs (src/vault-index/activity.ts)');
  });
});

describe('what the Obsidian plugin draws', () => {
  it.each(DRAWN)('is React and dayjs only, with no Next, no Node and no index: %s (ADR 0041)', (entry) => {
    expect(packagesReachedFrom(entry).filter((name) => !DRAWS_ANYWHERE.test(name))).toEqual([]);
  });

  it("leaves the site's editor and rendering out, which its own pages reach", () => {
    const reached = packagesReachedFrom('features/projects/ProjectBoardPage.tsx').join(' ');
    expect(reached).toContain('@codemirror/view (src/features/editor/');
    expect(reached).toContain('react-markdown (src/features/note/');
    expect(reached).toContain('next/link (src/features/projects/SiteProjectsHost.tsx)');
  });
});
