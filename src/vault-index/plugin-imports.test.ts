import { describe, expect, it } from 'vitest';
import { modulesReachedFrom, packagesReachedFrom } from '@/testing/imports';

const FILES_AND_PROGRAMS = /^(node:)?(fs|child_process)(\/| )/;
/** What draws the header and the pages for a host that is not the site (ADR 0041, 0042, 0044, 0045); the desk has `desk-imports.test.ts`. */
const DRAWN = [
  'features/shell/NamePlate.tsx',
  'features/shell/TabStrip.tsx',
  'features/projects/ProjectsView.tsx',
  'features/projects/ProjectBoard.tsx',
  'features/projects/ProjectTimeline.tsx',
  'features/projects/projects-host.tsx',
  'features/corkboard/Corkboard.tsx',
  'features/drawer/Drawer.tsx',
  'features/pinned/PinnedFolder.tsx',
  'features/registers/Registers.tsx',
];
/** Where those pages, and the plugin itself, take their texts from. */
const TEXTS = 'shared/i18n/shared-messages.ts';
/** The site's two dictionaries, and the texts of the pages the plugin does not have (ADR 0008). */
const TEXTS_OF_THE_SITE =
  /^src\/shared\/i18n\/(fr|en)(\.ts|\/(?!shell|desk|projects|corkboard|drawer|registers|numbers).*)$/;
const DRAWS_ANYWHERE = /^(react|dayjs)(\/| )/;
/** What the project pages are worked out from. */
const PROJECTS_DATA = ['features/projects/projects-data.ts', 'features/projects/opened-note.ts'];
/** What the corkboard is worked out from, and laid out with. */
const CORKBOARD_DATA = ['features/corkboard/corkboard-data.ts', 'features/corkboard/layout.ts'];
/** What the drawers, the pinned tabs and the registers are worked out from. */
const READING_DATA = [
  'features/drawer/drawer-data.ts',
  'features/pinned/pinned-view.ts',
  'features/registers/registers-data.ts',
];
/** The modules the plugin changes a vault with, through the access it gives them (ADR 0040). */
const AUTHORING = ['authoring/projects.ts', 'authoring/properties.ts', 'authoring/find-project.ts'];
/** What the plugin's bundle may hold or ask Node for. */
const BUNDLED = /^(dayjs(\/\S+)?|js-yaml|d3-force|node:path|node:sqlite) /;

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

  it.each([...AUTHORING, ...PROJECTS_DATA, ...CORKBOARD_DATA, ...READING_DATA])(
    'reaches only packages the plugin may bundle: %s (ADR 0040, 0041, 0042, 0044, 0045)',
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
  it.each(DRAWN)(
    'is React and dayjs only, with no Next, no Node and no index: %s (ADR 0041, 0042, 0044, 0045)',
    (entry) => {
      expect(packagesReachedFrom(entry).filter((name) => !DRAWS_ANYWHERE.test(name))).toEqual([]);
    },
  );

  it("leaves the site's editor and rendering out, which its own pages reach", () => {
    const reached = packagesReachedFrom('features/projects/ProjectBoardPage.tsx').join(' ');
    expect(reached).toContain('@codemirror/view (src/features/editor/');
    expect(reached).toContain('react-markdown (src/features/note/');
    expect(reached).toContain('next/link (src/features/projects/SiteProjectsHost.tsx)');
  });

  it.each([...DRAWN, 'features/desk/Desk.tsx', TEXTS])(
    'brings no text of a page only the site has, which would weigh on the plugin: %s (ADR 0008)',
    (entry) => {
      expect(modulesReachedFrom(entry).filter((file) => TEXTS_OF_THE_SITE.test(file))).toEqual([]);
    },
  );

  it("takes its texts from the shared ones, where the site's settings reach theirs", () => {
    expect(modulesReachedFrom('features/projects/ProjectBoard.tsx')).toContain('src/shared/i18n/fr/projects.ts');
    expect(modulesReachedFrom('features/settings/SettingsForm.tsx')).toContain('src/shared/i18n/fr/settings.ts');
  });
});
