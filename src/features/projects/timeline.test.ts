import { describe, expect, it } from 'vitest';
import { timelineToday, timelineView, type TimelineTask } from './timeline';

const task = (title: string, properties: TimelineTask['properties'], parent: string | null = null): TimelineTask => ({
  path: `P/${title}.md`,
  title,
  status: 'To do',
  properties,
  parent,
});
const dates = { start: 'start', end: 'due' };
const today = new Date(2026, 11, 12);

describe('the timeline', () => {
  it('places each task by its start and end dates, a day being one step, a week of margin around the tasks and today', () => {
    const view = timelineView(
      [
        task('Design', { start: '2026-12-01', due: '2026-12-20' }),
        task('Launch', { start: '2026-11-20', due: '2026-11-28' }),
      ],
      dates,
      today,
    );
    expect(view.start).toBe('2026-11-13');
    expect(view.end).toBe('2026-12-27');
    expect(view.days).toBe(45);
    expect(view.rows.map((row) => [row.title, row.offset, row.length])).toEqual([
      ['Launch', 7, 9],
      ['Design', 18, 20],
    ]);
    expect(view.today).toBe(29);
  });

  it('marks a task with one date on that day, and orders a reversed pair', () => {
    const view = timelineView(
      [
        task('Due only', { due: '2026-12-05' }),
        task('Start only', { start: '2026-12-01' }),
        task('Reversed', { start: '2026-12-04', due: '2026-12-02' }),
      ],
      dates,
      today,
    );
    expect(view.rows.map((row) => [row.title, row.offset, row.length, row.from, row.to])).toEqual([
      ['Start only', 7, 1, '2026-12-01', '2026-12-01'],
      ['Reversed', 8, 3, '2026-12-02', '2026-12-04'],
      ['Due only', 11, 1, '2026-12-05', '2026-12-05'],
    ]);
  });

  it('lists apart the tasks without a date it can read, and keeps today on the timeline though no task reaches it', () => {
    const view = timelineView(
      [
        task('Dated', { start: '2026-12-01T09:30:00' }),
        task('Vague', { start: 'next week', due: 12 }),
        task('None', {}),
      ],
      dates,
      today,
    );
    expect(view.rows.map((row) => row.title)).toEqual(['Dated']);
    expect(view.unscheduled.map((task) => task.title)).toEqual(['None', 'Vague']);
    expect([view.start, view.end, view.today]).toEqual(['2026-11-24', '2026-12-19', 18]);
  });

  it('reads the date properties the config names', () => {
    const view = timelineView(
      [task('A', { begin: '2026-12-01', deadline: '2026-12-02', start: '2025-01-01' })],
      { start: 'begin', end: 'deadline' },
      today,
    );
    expect(view.rows.map((row) => [row.from, row.to])).toEqual([['2026-12-01', '2026-12-02']]);
  });

  it('starts a new month where it falls', () => {
    const view = timelineView([task('A', { start: '2026-11-28', due: '2027-01-02' })], dates, today);
    expect(view.months).toEqual([
      { month: '2026-11', offset: 0, length: 10 },
      { month: '2026-12', offset: 10, length: 31 },
      { month: '2027-01', offset: 41, length: 9 },
    ]);
  });

  it('numbers each day of its axis and marks the weekends', () => {
    const view = timelineView([task('Monday', { start: '2026-12-07' })], dates, today);
    expect(view.start).toBe('2026-11-30');
    expect(view.axis.slice(0, 8)).toEqual([
      { day: 30, weekend: false },
      { day: 1, weekend: false },
      { day: 2, weekend: false },
      { day: 3, weekend: false },
      { day: 4, weekend: false },
      { day: 5, weekend: true },
      { day: 6, weekend: true },
      { day: 7, weekend: false },
    ]);
    expect(view.axis).toHaveLength(view.days);
  });

  it('keeps a year on either side of today: a task beyond it is listed apart, a task across it is cut at its edge', () => {
    const view = timelineView(
      [
        task('Typo', { start: '2062-12-01' }),
        task('Long', { start: '2024-01-01', due: '2026-12-20' }),
        task('Near', { start: '2026-12-10' }),
      ],
      dates,
      today,
    );
    expect(view.farOff.map((far) => far.title)).toEqual(['Typo']);
    expect([view.start, view.end, view.days]).toEqual(['2025-12-05', '2026-12-27', 388]);
    expect(view.rows.map((row) => [row.title, row.from, row.to, row.offset, row.length])).toEqual([
      ['Long', '2024-01-01', '2026-12-20', 7, 374],
      ['Near', '2026-12-10', '2026-12-10', 370, 1],
    ]);
  });

  it('still runs around today when every dated task is beyond its reach, so the project is not taken for one without dates', () => {
    const view = timelineView([task('Typo', { start: '2062-12-01' })], dates, today);
    expect(view.rows).toEqual([]);
    expect(view.farOff.map((far) => far.title)).toEqual(['Typo']);
    expect(view.days).toBeGreaterThan(0);
    expect(view.today).toBe(7);
  });

  it('runs from a month before today to three months after when no task has a date, its days there to scroll', () => {
    const view = timelineView([task('None', {})], dates, today);
    expect(view.rows).toEqual([]);
    expect([view.start, view.end]).toEqual(['2026-11-12', '2027-03-12']);
    expect(view.days).toBe(121);
    expect(view.axis).toHaveLength(121);
    expect(view.today).toBe(30);
    expect(view.months.map((month) => month.month)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02', '2027-03']);
    expect(view.farOff).toEqual([]);
    expect(view.unscheduled).toHaveLength(1);
  });
});

describe('timelineToday', () => {
  it('is today, or the day KASTEN_TODAY names, so the end-to-end timeline does not age with its fixture', () => {
    const now = new Date();
    expect(timelineToday({}).toDateString()).toBe(now.toDateString());
    expect(timelineToday({ KASTEN_TODAY: '2026-12-12' })).toEqual(new Date(2026, 11, 12));
    expect(timelineToday({ KASTEN_TODAY: 'soon' }).toDateString()).toBe(now.toDateString());
  });
});
