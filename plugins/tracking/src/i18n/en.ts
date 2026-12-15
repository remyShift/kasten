import type { Messages } from './fr';

const number = (count: number, options?: Intl.NumberFormatOptions) => count.toLocaleString('en-US', options);
/** English counts zero as plural ("0 cards"), where French keeps it singular. */
const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

export const en: Messages = {
  locale: 'en',
  dates: {
    day: 'MMMM D',
    fullDay: 'MMMM D, YYYY',
    weekday: 'dddd, MMMM D',
    fullWeekday: 'dddd, MMMM D, YYYY',
  },
  pinned: {
    folder: (folder: string) => `FOLDER · ${folder}`,
    tasks: (count: number) => `${number(count)} ${plural(count, 'task', 'tasks')}`,
    projectNote: 'Project card',
    countsLabel: 'Tasks by status',
    viewsLabel: 'Views',
    views: { arrivals: 'By arrival day', history: 'History', followUps: 'Follow-ups' },
    noTasks: 'No tasks here: no card in this folder has a status property.',
    withoutStatus: (count: number) => `${number(count)} ${plural(count, 'card', 'cards')} without a status, left aside`,
    withoutStatusHint:
      'I only follow the cards with a status property, a text or a number. Add it in Obsidian to the ones you want to see here.',
    missingTitle: 'Nothing to follow here… yet.',
    missing: (folder: string) =>
      `The folder ${folder} has no card yet. Create it in the vault, then put one card per task in it, with a status property:`,
    missingColumns: (note: string, columns: string[]) =>
      `Columns, in order, live in ${note} as a columns property; without one: ${columns.join(', ')}.`,
    filtersLabel: 'Filters',
    statusFilter: 'Status',
    allStatuses: 'All',
    propertyFilter: 'Property',
    noProperty: 'None',
    valueFilter: 'Value',
    allValues: 'All',
    shown: (count: number, total: number) =>
      count === total ? `${number(total)} ${plural(total, 'task', 'tasks')}` : `${number(count)} of ${number(total)}`,
    noMatch: 'Nothing gets through these filters. Loosen up a little.',
    arrivals: (count: number) => `${number(count)} ${plural(count, 'arrival', 'arrivals')}`,
    undated: "dated by the card's last change: the status moved outside Kasten",
    undatedArrival: "arrival dated by the card's last change, for want of a history",
    field: (name: string) => `${name}:`,
    details: (title: string) => `Details for ${title}`,
    historyEntry: (status: string, day: string) => `${status} on ${day}`,
    rule: (status: string, days: number) =>
      `“${status}”: follow up after ${number(days)} ${plural(days, 'day', 'days')}`,
    noFollowUps: 'Nobody to chase today. Enjoy it.',
    waiting: (days: number, status: string) => `${number(days)} ${plural(days, 'day', 'days')} in “${status}”`,
    since: (date: string) => `since ${date}`,
    statusOf: (title: string) => `Status of ${title}`,
    conflict: (status: string) =>
      status
        ? `The status changed meanwhile (in Obsidian?): it now reads “${status}”. Nothing was overwritten; pick again if you need to.`
        : 'This card has no status any more. Nothing was overwritten.',
    gone: 'This card is gone from the disk.',
    failed: 'The status could not be changed.',
  },
  plugin: {
    unreachable: 'Kasten isn’t answering. Reload the tab.',
  },
};
