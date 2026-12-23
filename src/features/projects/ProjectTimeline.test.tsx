// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fr } from '@/shared/i18n/fr';
import { givenHost } from '@/testing/given-host';
import { stubIntersectionObserver } from '@/testing/intersection-observer';
import { projectsSourceOf } from '@/testing/projects-source';
import { indexVault, type VaultFiles } from '@/testing/temp-vault';
import { vaultDatesOf } from '@/vault-index/date-format';
import { boardView } from './projects-data';
import { ProjectTimeline } from './ProjectTimeline';

beforeEach(() => {
  stubIntersectionObserver();
  // jsdom lays nothing out: no size to follow, and nowhere to scroll to.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollTo = () => {};
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** Draws the timeline of the project `Site` of a vault, its dates read as that vault writes them. */
async function showTimeline(files: VaultFiles) {
  const vault = await indexVault(files);
  const board = (await boardView(projectsSourceOf(vault), 'Site'))!;
  const { wrapper } = givenHost({ dateNotation: vaultDatesOf(vault.settings, vault.dateFormat) });
  render(
    <ProjectTimeline
      board={board}
      dates={vault.settings.projects.timeline}
      today={new Date(2026, 11, 12)}
      opened={null}
      text={null}
    />,
    { wrapper },
  );
}

describe('the timeline of a vault that writes the day first (ADR 0048)', () => {
  it('places its tasks by their dates', async () => {
    await showTimeline({
      'Projects/Site/Launch.md': '---\nstatus: To do\nstart: 03-12-2026\ndue: 15-12-2026\n---\n',
    });
    expect(screen.getByRole('link', { name: 'Launch, du 3 décembre au 15 décembre' })).toBeTruthy();
    expect(screen.queryByText(fr.projects.emptyTimeline)).toBeNull();
  });

  it('names the format it reads when no task has a date', async () => {
    await showTimeline({
      'Projects/Site/Launch.md': '---\nstatus: To do\n---\n',
      'Journal/Day.md': '---\ncreated: 15-12-2026\n---\n',
    });
    expect(screen.getByText(fr.projects.emptyTimelineHint('start', 'due', 'DD-MM-YYYY'))).toBeTruthy();
  });
});
