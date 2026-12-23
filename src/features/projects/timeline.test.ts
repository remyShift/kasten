import { describe, expect, it } from 'vitest';
import { timelineToday, timelineView, type TimelineTask } from './timeline';

const task = (title: string, properties: TimelineTask['properties'], parent: string | null = null): TimelineTask => ({
  path: `P/${title}.md`,
  title,
  status: 'To do',
  properties,
  parent,
});
const ISO = { format: 'YYYY-MM-DD', locale: 'en' };
const dates = { start: 'start', end: 'due', notation: ISO };
const today = new Date(2026, 11, 12);

describe('the timeline', () => {
  it('places each task by its start and end dates, a day being one step, on three months before today and six after', () => {
    const view = timelineView(
      [
        task('Design', { start: '2026-12-01', due: '2026-12-20' }),
        task('Launch', { start: '2026-11-20', due: '2026-11-28' }),
      ],
      dates,
      today,
    );
    expect(view.start).toBe('2026-09-13');
    expect(view.end).toBe('2027-06-10');
    expect(view.days).toBe(271);
    expect(view.rows.map((row) => [row.title, row.offset, row.length])).toEqual([
      ['Launch', 68, 9],
      ['Design', 79, 20],
    ]);
    expect(view.today).toBe(90);
  });

  it('runs a week past a task dated beyond its three months before today or six after', () => {
    const view = timelineView(
      [task('Early', { start: '2026-06-01' }), task('Late', { due: '2027-08-01' })],
      dates,
      today,
    );
    expect([view.start, view.end]).toEqual(['2026-05-25', '2027-08-08']);
    expect(view.rows.map((row) => row.offset)).toEqual([7, 433]);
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
      ['Start only', 79, 1, '2026-12-01', '2026-12-01'],
      ['Reversed', 80, 3, '2026-12-02', '2026-12-04'],
      ['Due only', 83, 1, '2026-12-05', '2026-12-05'],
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
    expect([view.start, view.end, view.today]).toEqual(['2026-09-13', '2027-06-10', 90]);
  });

  it("reads the dates in the vault's format, with or without a time, and YYYY-MM-DD beside them", () => {
    const dayFirst = { ...dates, notation: { format: 'DD-MM-YYYY', locale: 'en' } };
    const view = timelineView(
      [
        task('Day first', { start: '03-12-2026', due: '15-12-2026' }),
        task('Timed', { start: '16-12-2026 14:30' }),
        task('By Obsidian', { due: '2026-12-17' }),
        task('Impossible', { due: '31-02-2026' }),
      ],
      dayFirst,
      today,
    );
    expect(view.rows.map((row) => [row.title, row.from, row.to])).toEqual([
      ['Day first', '2026-12-03', '2026-12-15'],
      ['Timed', '2026-12-16', '2026-12-16'],
      ['By Obsidian', '2026-12-17', '2026-12-17'],
    ]);
    expect(view.unscheduled.map((undated) => undated.title)).toEqual(['Impossible']);
  });

  it('reads a format of digits alone, which YAML takes for a number', () => {
    const digits = { ...dates, notation: { format: 'YYYYMMDD', locale: 'en' } };
    const view = timelineView([task('Digits', { start: 20261215, due: 12 })], digits, today);
    expect(view.rows.map((row) => [row.from, row.to])).toEqual([['2026-12-15', '2026-12-15']]);
  });

  it('reads the date properties the config names', () => {
    const view = timelineView(
      [task('A', { begin: '2026-12-01', deadline: '2026-12-02', start: '2025-01-01' })],
      { start: 'begin', end: 'deadline', notation: ISO },
      today,
    );
    expect(view.rows.map((row) => [row.from, row.to])).toEqual([['2026-12-01', '2026-12-02']]);
  });

  it('starts a new month where it falls', () => {
    const view = timelineView([task('A', { start: '2026-12-02' })], dates, today);
    expect(view.months.slice(0, 3)).toEqual([
      { month: '2026-09', offset: 0, length: 18 },
      { month: '2026-10', offset: 18, length: 31 },
      { month: '2026-11', offset: 49, length: 30 },
    ]);
    expect(view.months.at(-1)).toEqual({ month: '2027-06', offset: 261, length: 10 });
  });

  it('numbers each day of its axis and marks the weekends', () => {
    const view = timelineView([task('Monday', { start: '2026-06-08' })], dates, today);
    expect(view.start).toBe('2026-06-01');
    expect(view.axis.slice(0, 8)).toEqual([
      { day: 1, weekend: false },
      { day: 2, weekend: false },
      { day: 3, weekend: false },
      { day: 4, weekend: false },
      { day: 5, weekend: false },
      { day: 6, weekend: true },
      { day: 7, weekend: true },
      { day: 8, weekend: false },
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
    expect([view.start, view.end, view.days]).toEqual(['2025-12-05', '2027-06-10', 553]);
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
    expect(view.today).toBe(90);
  });

  it('runs on the same months around today when no task has a date, its days there to scroll', () => {
    const view = timelineView([task('None', {})], dates, today);
    expect(view.rows).toEqual([]);
    expect([view.start, view.end]).toEqual(['2026-09-13', '2027-06-10']);
    expect(view.axis).toHaveLength(271);
    expect(view.today).toBe(90);
    expect(view.months.map((month) => month.month)).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
      '2027-03',
      '2027-04',
      '2027-05',
      '2027-06',
    ]);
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
