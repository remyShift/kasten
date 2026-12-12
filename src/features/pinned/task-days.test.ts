import { describe, expect, it } from 'vitest';
import type { Properties } from '@/vault-index/frontmatter';
import {
  arrivalsByDay,
  daysBetween,
  followUpsDue,
  historyByDay,
  historyEntries,
  localDay,
  type DatedTask,
} from './task-days';

/** A task of the board, last modified on `modified` (a local day). */
const task = (title: string, properties: Properties, modified = '2026-12-12'): DatedTask => ({
  path: `Jobs/${title}.md`,
  title,
  status: String(properties.status),
  properties,
  modified,
});

describe('days', () => {
  it('writes a date as its local day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('counts whole days between two days, across a change of hour', () => {
    expect(daysBetween('2026-12-09', '2026-12-12')).toBe(3);
    expect(daysBetween('2026-03-28', '2026-03-30')).toBe(2);
    expect(daysBetween('2026-12-12', '2026-12-12')).toBe(0);
  });
});

describe('a task history', () => {
  it('reads the dated entries the app writes, in order, and skips anything else', () => {
    const acme = task('Acme', {
      status: 'Applied',
      history: ['2026-12-08 Found', 'not dated', '2026-12-09  Followed up ', '2026-12-10', '2026-13-01 Bad'],
    });
    expect(historyEntries(acme)).toEqual([
      { day: '2026-12-08', status: 'Found' },
      { day: '2026-12-09', status: 'Followed up' },
    ]);
    expect(historyEntries(task('Solo', { status: 'Found', history: '2026-12-08 Found' }))).toEqual([
      { day: '2026-12-08', status: 'Found' },
    ]);
    expect(historyEntries(task('None', { status: 'Found' }))).toEqual([]);
  });
});

describe('tasks by the day they arrived', () => {
  it('groups tasks by their first history entry, else the day the note was modified, newest day first', () => {
    const tasks = [
      task('Acme', { status: 'Applied', history: ['2026-12-08 Found', '2026-12-09 Applied'] }),
      task('Globex', { status: 'Found', history: ['2026-12-10 Found'] }),
      task('Initech', { status: 'Found' }, '2026-12-08'),
      task('Hooli', { status: 'Found', history: ['2026-12-10 Found'] }),
    ];
    expect(arrivalsByDay(tasks).map((day) => [day.day, day.tasks.map((task) => [task.title, task.dated])])).toEqual([
      [
        '2026-12-10',
        [
          ['Globex', true],
          ['Hooli', true],
        ],
      ],
      [
        '2026-12-08',
        [
          ['Acme', true],
          ['Initech', false],
        ],
      ],
    ]);
  });
});

describe('the history of every task, day by day', () => {
  it('lists each status change under its day, newest day first', () => {
    const tasks = [
      task('Acme', { status: 'Applied', history: ['2026-12-08 Found', '2026-12-09 Applied'] }),
      task('Globex', { status: 'Found', history: ['2026-12-09 Found'] }),
    ];
    expect(historyByDay(tasks)).toEqual([
      {
        day: '2026-12-09',
        entries: [
          { path: 'Jobs/Acme.md', title: 'Acme', status: 'Applied', dated: true },
          { path: 'Jobs/Globex.md', title: 'Globex', status: 'Found', dated: true },
        ],
      },
      { day: '2026-12-08', entries: [{ path: 'Jobs/Acme.md', title: 'Acme', status: 'Found', dated: true }] },
    ]);
  });

  it('dates a status the history does not explain by the day the note was modified', () => {
    const tasks = [
      task('Acme', { status: 'Interview', history: ['2026-12-08 Found'] }, '2026-12-11'),
      task('Globex', { status: 'Found' }, '2026-12-10'),
    ];
    expect(historyByDay(tasks)).toEqual([
      { day: '2026-12-11', entries: [{ path: 'Jobs/Acme.md', title: 'Acme', status: 'Interview', dated: false }] },
      { day: '2026-12-10', entries: [{ path: 'Jobs/Globex.md', title: 'Globex', status: 'Found', dated: false }] },
      { day: '2026-12-08', entries: [{ path: 'Jobs/Acme.md', title: 'Acme', status: 'Found', dated: true }] },
    ]);
  });

  it('keeps several changes of one task on one day in their order', () => {
    const acme = task('Acme', { status: 'Applied', history: ['2026-12-09 Found', '2026-12-09 Applied'] });
    expect(historyByDay([acme])[0].entries.map((entry) => entry.status)).toEqual(['Found', 'Applied']);
  });
});

describe('follow-ups due', () => {
  const today = '2026-12-12';
  const rules = { Applied: 3, 'Followed up': 7 };

  it('lists the tasks still in a status for at least its number of days, longest waiting first', () => {
    const tasks = [
      task('Acme', { status: 'Applied', history: ['2026-12-08 Found', '2026-12-09 Applied'] }),
      task('Globex', { status: 'Applied', history: ['2026-12-10 Applied'] }),
      task('Initech', { status: 'Applied', history: ['2026-12-01 Applied'] }),
      task('Hooli', { status: 'Followed up', history: ['2026-12-04 Followed up'] }),
      task('Umbrella', { status: 'Found', history: ['2026-11-01 Found'] }),
    ];
    expect(
      followUpsDue(tasks, rules, today).map((followUp) => [
        followUp.task.title,
        followUp.since,
        followUp.days,
        followUp.dated,
      ]),
    ).toEqual([
      ['Initech', '2026-12-01', 11, true],
      ['Hooli', '2026-12-04', 8, true],
      ['Acme', '2026-12-09', 3, true],
    ]);
  });

  it('counts from the day the note was modified when the status was changed outside the app', () => {
    const acme = task('Acme', { status: 'Applied', history: ['2026-12-01 Found'] }, '2026-12-05');
    expect(followUpsDue([acme], rules, today)).toMatchObject([{ since: '2026-12-05', days: 7, dated: false }]);
  });

  it('counts from the last time the task entered its status', () => {
    const acme = task('Acme', {
      status: 'Applied',
      history: ['2026-12-01 Applied', '2026-12-02 Found', '2026-12-11 Applied'],
    });
    expect(followUpsDue([acme], rules, today)).toEqual([]);
  });

  it('has nothing due without rules', () => {
    expect(followUpsDue([task('Acme', { status: 'Applied', history: ['2026-01-01 Applied'] })], {}, today)).toEqual([]);
  });
});
