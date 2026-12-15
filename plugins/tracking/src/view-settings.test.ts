import { describe, expect, it } from 'vitest';
import { pinnedViewSettings } from './view-settings';

describe('the view settings a project note gives its pinned tab (ADR 0021)', () => {
  it('reads the view, the days before a follow-up and the colours, by status', () => {
    expect(
      pinnedViewSettings({
        view: 'history',
        followUp: ['Applied: 7', 'Followed up: 14'],
        colors: ['Rejected: red', 'Interview: green'],
      }),
    ).toEqual({
      view: 'history',
      followUp: { Applied: 7, 'Followed up': 14 },
      colors: { Rejected: 'red', Interview: 'green' },
    });
  });

  it('gives the defaults to a note without them, or to no note at all', () => {
    const defaults = { view: 'arrivals', followUp: {}, colors: {} };
    expect(pinnedViewSettings({ columns: ['To do'] })).toEqual(defaults);
    expect(pinnedViewSettings(undefined)).toEqual(defaults);
  });

  it('splits a follow-up at its last colon, so a status may hold one', () => {
    expect(pinnedViewSettings({ followUp: ['Step 1: call: 3'] }).followUp).toEqual({ 'Step 1: call': 3 });
  });

  it('leaves out what does not read: a view it does not know, days that are not a whole number above zero', () => {
    const read = pinnedViewSettings({
      view: 'kanban',
      followUp: ['Applied', 'Found: 0', 'Rejected: -2', 'Interview: 1.5', 'Waiting: soon', ': 4', 5, 'Offer: 10'],
    });
    expect(read.view).toBe('arrivals');
    expect(read.followUp).toEqual({ Offer: 10 });
    expect(pinnedViewSettings({ followUp: 'Applied: 7' }).followUp).toEqual({});
  });

  it('reads the days whatever the spacing, the status trimmed', () => {
    expect(pinnedViewSettings({ followUp: ['  Applied :  7 '] }).followUp).toEqual({ Applied: 7 });
  });
});
