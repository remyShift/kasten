import { describe, expect, it } from 'vitest';
import { activityCalendar, monthLabelDays } from './activity-calendar';

// Thursday 11 December 2026.
const today = new Date(2026, 11, 11);
const days = (entries: [string, number][]) => new Map(entries);

describe('activityCalendar', () => {
  it('lays the days out in Monday-first weeks, from the first active day to today', () => {
    const cal = activityCalendar(
      days([
        ['2026-12-01', 3],
        ['2026-12-10', 1],
      ]),
      today,
    );
    expect(cal.weeks).toHaveLength(2);
    expect(cal.weeks[0]?.map((d) => d?.date ?? null)).toEqual([
      null,
      '2026-12-01',
      '2026-12-02',
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
    expect(cal.weeks[1]?.map((d) => d?.date ?? null)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
      null,
      null,
    ]);
  });

  it('starts at the first active day: earlier days of that week are blank', () => {
    const cal = activityCalendar(days([['2026-12-03', 1]]), today);
    expect(cal.weeks[0]?.map((d) => d?.date ?? null)).toEqual([
      null,
      null,
      null,
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
    ]);
  });

  it('covers at most the given number of weeks', () => {
    const cal = activityCalendar(
      days([
        ['2020-01-01', 1],
        ['2026-12-10', 1],
      ]),
      today,
      4,
    );
    expect(cal.weeks).toHaveLength(4);
    expect(cal.weeks[0]?.[0]?.date).toBe('2026-11-16');
  });

  it('grades busy days into four levels and leaves silent days at zero', () => {
    const cal = activityCalendar(
      days([
        ['2026-12-07', 1],
        ['2026-12-08', 2],
        ['2026-12-09', 10],
        ['2026-12-10', 40],
      ]),
      today,
    );
    expect(cal.weeks[0]?.slice(0, 5).map((d) => d?.level)).toEqual([1, 2, 3, 4, 0]);
  });

  it('counts the active days out of the days covered', () => {
    const cal = activityCalendar(
      days([
        ['2026-12-01', 3],
        ['2026-12-10', 1],
      ]),
      today,
    );
    expect(cal).toMatchObject({ activeDays: 2, coveredDays: 11, firstDay: '2026-12-01' });
  });

  it('finds the longest silence, the one still running included', () => {
    expect(
      activityCalendar(
        days([
          ['2026-11-01', 1],
          ['2026-11-20', 1],
          ['2026-12-10', 1],
        ]),
        today,
      ).longestSilence,
    ).toEqual({
      days: 19,
      from: '2026-11-21',
      to: '2026-12-09',
    });
    expect(activityCalendar(days([['2026-11-01', 1]]), today).longestSilence).toEqual({
      days: 40,
      from: '2026-11-02',
      to: '2026-12-11',
    });
  });

  it('ignores silences shorter than a week', () => {
    expect(
      activityCalendar(
        days([
          ['2026-12-01', 1],
          ['2026-12-05', 1],
          ['2026-12-11', 1],
        ]),
        today,
      ).longestSilence,
    ).toBeNull();
  });

  it('finds the busiest day', () => {
    expect(
      activityCalendar(
        days([
          ['2026-12-01', 3],
          ['2026-12-10', 9],
        ]),
        today,
      ).busiestDay,
    ).toEqual({ date: '2026-12-10', count: 9 });
  });

  it('is empty without activity', () => {
    expect(activityCalendar(new Map(), today)).toEqual({
      weeks: [],
      activeDays: 0,
      coveredDays: 0,
      firstDay: null,
      longestSilence: null,
      busiestDay: null,
    });
  });

  it('ignores activity dated after today', () => {
    expect(activityCalendar(days([['2027-01-15', 5]]), today)).toMatchObject({
      weeks: [],
      activeDays: 0,
      firstDay: null,
    });
    const cal = activityCalendar(
      days([
        ['2026-12-10', 1],
        ['2027-01-15', 50],
      ]),
      today,
    );
    expect(cal).toMatchObject({ firstDay: '2026-12-10', activeDays: 1, busiestDay: { date: '2026-12-10', count: 1 } });
  });

  it('shows the busiest days at the darkest level, even when every busy day counts the same', () => {
    const cal = activityCalendar(
      days([
        ['2026-12-09', 3],
        ['2026-12-10', 3],
      ]),
      today,
    );
    expect(cal.weeks[0]?.filter((d) => d && d.count > 0).map((d) => d?.level)).toEqual([4, 4]);
  });
});

describe('monthLabelDays', () => {
  it('names the month a week opens, and the first week after its first day', () => {
    // Monday 2 November to Friday 11 December: the first week names November, the week of 1 December names December.
    const cal = activityCalendar(days([['2026-11-02', 1]]), today);
    expect(monthLabelDays(cal.weeks)).toEqual(['2026-11-02', null, null, null, '2026-12-01', null]);
  });

  it('leaves the first week unnamed when the next one opens a month, so the two names never overprint', () => {
    // Monday 23 November: the next week holds 1 December.
    const cal = activityCalendar(days([['2026-11-23', 1]]), today);
    expect(monthLabelDays(cal.weeks)).toEqual([null, '2026-12-01', null]);
  });
});
