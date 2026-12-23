import type { registers as french } from '../fr/registers';
import { number, plural } from './numbers';

const WORDS_PER_NOVEL = 80_000;

export const registers: typeof french = {
  title: 'The registers',
  subtitle: 'Everything the drawer knows about you, stamped and dated.',
  figures: 'By the numbers',
  kpi: {
    notes: 'Cards',
    words: 'Words',
    links: 'Links',
    orphans: 'Orphans',
    unreferenced: 'Uncited',
  },
  kpiNote: {
    captured: (count: number) => (count === 0 ? 'all filed' : `${count} still to file`),
    filed: 'in the drawer',
    novels: (words: number) => {
      const novels = Math.round(words / WORDS_PER_NOVEL);
      return novels < 1 ? 'not a novel yet' : `about ${novels} ${plural(novels, 'novel', 'novels')}`;
    },
    perNote: (ratio: number) => `${number(ratio, { maximumFractionDigits: 1 })} per card`,
    outOf: (count: number) => `out of ${number(count)}`,
    orphans: 'to pin up',
    unreferenced: 'nobody cites them',
  },
  calendarSummary: (active: number, covered: number) =>
    `${number(active)} ${plural(active, 'day', 'days')} stamped out of ${number(covered)}`,
  calendarTitle: 'DATE STAMP',
  days: {
    activity: {
      active: 'Active days',
      calendar: (since: string) => `DATE STAMP · EVERY DAY SINCE ${since.toUpperCase()}`,
      calendarLabel: (active: number, covered: number) =>
        `Activity calendar: ${active} active ${plural(active, 'day', 'days')} out of ${covered}`,
      count: (count: number) => `${number(count)} ${plural(count, 'visit', 'visits')}`,
      silence: (days: number, from: string, to: string) =>
        `${days} ${plural(days, 'day', 'days')} without a single visit, from ${from} to ${to}. no judgment.`,
      none: 'No visits on record.',
    },
    creations: {
      active: 'Days with new cards',
      calendar: (since: string) => `DATE STAMP · THE CARDS CREATED SINCE ${since.toUpperCase()}`,
      calendarLabel: (active: number, covered: number) =>
        `Calendar of the cards created: ${active} ${plural(active, 'day', 'days')} with new cards out of ${covered}`,
      count: (count: number) => `${number(count)} new ${plural(count, 'card', 'cards')}`,
      silence: (days: number, from: string, to: string) =>
        `${days} ${plural(days, 'day', 'days')} without a new card, from ${from} to ${to}. no judgment.`,
      none: 'No card with a date of its own.',
    },
  },
  calendarDay: (date: string, counted: string) => `${date}: ${counted}`,
  legendLess: 'none',
  legendMore: 'lots',
  noRecords: 'No records yet: nothing stamped.',
  thousands: (count: string) => `${count}k`,
  noValue: '·',
  inventory: 'Inventory by drawer',
  drawer: 'DRAWER',
  notes: 'CARDS',
  words: 'WORDS',
  wordsPerNote: 'WORDS/CARD',
  outsideDrawers: 'Outside the drawers',
  longest: (label: string, times: string) => `${label} writes ${times} times longer than the average card.`,
  hubs: 'Most cited',
  hubsCaption: 'number of cards that point to them',
  noHubs: 'No card points to another.',
  linksState: 'STATE OF THE LINKS',
  linksPerNote: 'Links per card',
  orphansShare: 'Orphans',
  unreferencedShare: 'Uncited',
  toWrite: 'Cards to write',
  share: (count: number, total: number) => `${number(count)} (${total === 0 ? 0 : Math.round((count / total) * 100)}%)`,
  records: 'RECORDS',
  busiestMonth: 'Busiest month',
  quietestMonth: 'Quietest month',
  busiestDay: 'Best day',
  orphans: (count: number) => `ORPHANS · ${count}`,
  orphansCaption: 'no backlink in, no link out to an existing card',
  unreferenced: (count: number) => `UNCITED · ${count}`,
  unreferencedCaption: 'nobody cites them, whatever links they have',
  more: (count: number) => `and ${count} more`,
  none: 'None.',
  unresolved: 'CARDS TO WRITE',
  unresolvedCaption: "links lead there, the card doesn't exist",
  asked: (count: number) => `wanted by ${count} ${plural(count, 'card', 'cards')}`,
  noUnresolved: 'No link leads into the void.',
  dailies: 'DAILIES KEPT',
  month: 'Month',
  dailiesCount: 'Dailies',
  noDailies: 'No daily found.',
};
