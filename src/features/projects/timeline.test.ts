import { describe, expect, it } from 'vitest';
import { timelineView, type TimelineTask } from './timeline';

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
  it('places each task by its start and end dates, a day being one step, over the span of every task', () => {
    const view = timelineView(
      [
        task('Design', { start: '2026-12-01', due: '2026-12-20' }),
        task('Launch', { start: '2026-11-20', due: '2026-11-28' }),
      ],
      dates,
      today,
    );
    expect(view.start).toBe('2026-11-20');
    expect(view.end).toBe('2026-12-20');
    expect(view.days).toBe(31);
    expect(view.rows.map((row) => [row.title, row.offset, row.length])).toEqual([
      ['Launch', 0, 9],
      ['Design', 11, 20],
    ]);
    expect(view.today).toBe(22);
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
      ['Start only', 0, 1, '2026-12-01', '2026-12-01'],
      ['Reversed', 1, 3, '2026-12-02', '2026-12-04'],
      ['Due only', 4, 1, '2026-12-05', '2026-12-05'],
    ]);
  });

  it('lists apart the tasks without a date it can read', () => {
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
    expect(view.today).toBeNull();
  });

  it('reads the date properties the config names', () => {
    const view = timelineView(
      [task('A', { begin: '2026-12-01', deadline: '2026-12-02', start: '2025-01-01' })],
      { start: 'begin', end: 'deadline' },
      today,
    );
    expect([view.start, view.end]).toEqual(['2026-12-01', '2026-12-02']);
  });

  it('starts a new month where it falls', () => {
    const view = timelineView([task('A', { start: '2026-11-28', due: '2027-01-02' })], dates, today);
    expect(view.months).toEqual([
      { month: '2026-11', offset: 0, length: 3 },
      { month: '2026-12', offset: 3, length: 31 },
      { month: '2027-01', offset: 34, length: 2 },
    ]);
  });

  it('is empty when no task has a date', () => {
    const view = timelineView([task('None', {})], dates, today);
    expect(view.rows).toEqual([]);
    expect(view.days).toBe(0);
    expect(view.unscheduled).toHaveLength(1);
  });
});
