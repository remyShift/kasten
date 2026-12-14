import { describe, expect, it } from 'vitest';
import { jobSearchOf, pickView, type Listing } from './model';
import type { Properties } from './vault-types';

const TODAY = new Date(2026, 11, 12, 9);
const MODIFIED = new Date(2026, 11, 10, 15).getTime();

const note = (path: string, properties: Properties) => ({
  path,
  title: path.split('/').pop()!.replace(/\.md$/, ''),
  properties,
  modified: MODIFIED,
});

const LISTING: Listing = {
  statuses: ['Found', 'Applied', 'Interview'],
  notes: [
    note('Jobs/Jobs.md', {
      columns: ['Found', 'Applied', 'Interview'],
      followUp: ['Applied: 3'],
      colors: ['Found: blue'],
    }),
    note('Jobs/globex.md', { status: 'Found', history: ['2026-12-10 Found'] }),
    note('Jobs/Acme.md', { status: 'Applied', history: ['2026-12-01 Found', '2026-12-02 Applied'] }),
    note('Jobs/Numbered.md', { status: 3 }),
    note('Jobs/Blank.md', { status: '  ' }),
    note('Jobs/Plain note.md', { company: 'Initech' }),
  ],
};

describe('jobSearchOf', () => {
  it('keeps the notes with a status as tasks, ordered by title, the project note and blank statuses left out', () => {
    const search = jobSearchOf(LISTING, 'Jobs', TODAY);
    expect(search.tasks.map(({ title, status, rawStatus }) => [title, status, rawStatus])).toEqual([
      ['Acme', 'Applied', 'Applied'],
      ['globex', 'Found', 'Found'],
      ['Numbered', '3', 3],
    ]);
  });

  it('dates each task by its note’s last change, in the reader’s own day', () => {
    expect(jobSearchOf(LISTING, 'Jobs', TODAY).tasks[0]?.modified).toBe('2026-12-10');
  });

  it("reads the project note's views, follow-ups and colours, and counts the tasks by status", () => {
    const search = jobSearchOf(LISTING, 'Jobs', TODAY);
    expect(search.project).toEqual({ name: 'Jobs', folder: 'Jobs', note: 'Jobs/Jobs.md' });
    expect(search.views).toEqual(['arrivals', 'history', 'followUps']);
    expect(search.followUp).toEqual({ Applied: 3 });
    expect(search.colors.Found).toBe('var(--color-drawer-2)');
    expect(search.counts).toEqual([
      { status: 'Found', count: 1 },
      { status: 'Applied', count: 1 },
      { status: 'Interview', count: 0 },
    ]);
    expect(search.followUps.map(({ task, days }) => [task.title, days])).toEqual([['Acme', 10]]);
  });

  it('has no project for a folder with no note, and says which note would set its columns', () => {
    const search = jobSearchOf({ statuses: ['To do', 'Done'], notes: [] }, 'Hunt/Offers', TODAY);
    expect(search.project).toBeNull();
    expect(search.expectedNote).toBe('Hunt/Offers/Offers.md');
    expect(search.columns).toEqual(['To do', 'Done']);
    expect(search.counts, 'no count stamps, as on the pinned tab').toEqual([]);
    expect(search.views).toEqual(['arrivals', 'history']);
  });
});

describe('pickView', () => {
  it("takes the view asked for when it is offered, else the project note's", () => {
    const search = jobSearchOf(LISTING, 'Jobs', TODAY);
    expect(pickView(search, 'history')).toBe('history');
    expect(pickView(search, null)).toBe('arrivals');
    expect(pickView({ ...search, views: ['arrivals', 'history'] }, 'followUps')).toBe('arrivals');
  });
});
